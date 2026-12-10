import "dotenv/config";
import { createHash, randomUUID } from "node:crypto";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import bcrypt from "bcryptjs";
import express from "express";
import jwt from "jsonwebtoken";
import { z, ZodError } from "zod";
import { firebase } from "./firebase.js";
import { PASSWORD_POLICY_MESSAGE, validatePassword } from "./password-policy.js";
import { createSession, createUser, deleteUserAccount, findUserByEmail, getAllUsers, getSessionOwner, getUser, revokeSession, revokeUserSessions, saveUser } from "./auth-store.js";
import { deleteRecord, loadCollection, loadMatchingRecords, loadOwnedRecords, loadRecord, saveRecord } from "./feature-store.js";
import { auditLogs, availabilityReports, notifications, notificationSubscriptions, priceConfirmations, priceReports, refuels, redemptions, rewardAccounts, rewardRules, rewards, stations, trips, users, vehicles } from "./store.js";
const app = express();
const configuredJwtSecret = process.env.JWT_SECRET;
if (!configuredJwtSecret || configuredJwtSecret.length < 32) {
    throw new Error("JWT_SECRET must be configured with at least 32 characters.");
}
if (process.env.VERCEL === "1" && !process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
    throw new Error("FIREBASE_SERVICE_ACCOUNT_JSON must be configured on Vercel for persistent accounts and sessions.");
}
const jwtSecret = configuredJwtSecret;
const accessTtl = process.env.ACCESS_TOKEN_TTL ?? "15m";
const refreshTtl = process.env.REFRESH_TOKEN_TTL ?? "30d";
const refreshCookieName = "petrovision_refresh";
const secureCookies = process.env.NODE_ENV === "production" || process.env.VERCEL === "1";
const refreshCookieOptions = {
    httpOnly: true,
    secure: secureCookies,
    sameSite: secureCookies ? "none" : "lax",
    path: "/api/auth"
};
const pointSchema = z.object({ latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180) });
app.use(express.json({ limit: "1mb" }));
const allowedOrigins = new Set([
    ...(process.env.FRONTEND_ORIGIN ?? "").split(",").map((origin) => origin.trim()).filter(Boolean),
    "http://localhost:5500",
    "http://127.0.0.1:5500",
    "http://localhost:5501",
    "http://127.0.0.1:5501"
]);
app.use((req, res, next) => {
    const origin = req.header("origin");
    if (origin && !allowedOrigins.has(origin)) {
        if (req.method === "OPTIONS")
            return res.sendStatus(403);
        return res.status(403).json({ error: "Origin not allowed" });
    }
    if (origin) {
        res.setHeader("Access-Control-Allow-Origin", origin);
        res.setHeader("Vary", "Origin");
        res.setHeader("Access-Control-Allow-Credentials", "true");
        res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
        res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
    }
    if (req.method === "OPTIONS")
        return res.sendStatus(origin ? 204 : 403);
    return next();
});
if (process.env.VERCEL !== "1") {
    app.use(express.static(resolve(dirname(fileURLToPath(import.meta.url)), "../../public"), { index: false }));
}
function publicUser(user) {
    const { passwordHash: _passwordHash, ...safeUser } = user;
    return safeUser;
}
async function issueTokens(user) {
    const sessionId = randomUUID();
    await createSession(sessionId, user.id);
    const claims = { sub: user.id, role: user.role, sid: sessionId };
    return {
        accessToken: jwt.sign({ ...claims, kind: "access" }, jwtSecret, { expiresIn: accessTtl }),
        refreshToken: jwt.sign({ ...claims, kind: "refresh" }, jwtSecret, { expiresIn: refreshTtl })
    };
}
function getCookie(req, name) {
    const prefix = `${name}=`;
    return req.header("cookie")
        ?.split(";")
        .map((cookie) => cookie.trim())
        .find((cookie) => cookie.startsWith(prefix))
        ?.slice(prefix.length);
}
function respondWithSession(res, user, tokens, status = 200) {
    res.cookie(refreshCookieName, tokens.refreshToken, refreshCookieOptions);
    return res.status(status).json({ user: publicUser(user), accessToken: tokens.accessToken });
}
async function authenticate(req, res, next) {
    const token = req.header("authorization")?.replace(/^Bearer\s+/i, "");
    if (!token)
        return res.status(401).json({ error: "Authentication required" });
    let payload;
    try {
        payload = jwt.verify(token, jwtSecret);
    }
    catch {
        return res.status(401).json({ error: "Invalid or expired token" });
    }
    if (payload.kind !== "access" || typeof payload.sub !== "string" || typeof payload.sid !== "string" || (await getSessionOwner(payload.sid)) !== payload.sub) {
        return res.status(401).json({ error: "Invalid or expired session" });
    }
    const user = await getUser(payload.sub);
    if (!user || user.suspended)
        return res.status(401).json({ error: "Account unavailable" });
    req.auth = { userId: user.id, role: user.role, sessionId: payload.sid };
    return next();
}
function requireAdmin(req, res, next) {
    if (req.auth?.role !== "admin")
        return res.status(403).json({ error: "Admin access required" });
    return next();
}
function validate(schema, value) {
    return schema.parse(value);
}
function routeId(req) {
    const id = req.params.id;
    return Array.isArray(id) ? id[0] ?? "" : id ?? "";
}
async function rewardAccount(userId) {
    let account = await loadRecord("rewardAccounts", rewardAccounts, userId);
    if (!account) {
        account = { userId, points: 0, contributions: 0, contributionStats: {}, badges: [] };
        await saveRecord("rewardAccounts", rewardAccounts, userId, account);
    }
    return account;
}
async function awardContribution(userId, contributionType) {
    const account = await rewardAccount(userId);
    await loadCollection("rewardRules", rewardRules, true);
    const rule = await loadRecord("rewardRules", rewardRules, contributionType);
    const points = rule?.points ?? 0;
    account.points += points;
    account.contributions += 1;
    account.contributionStats[contributionType] = (account.contributionStats[contributionType] ?? 0) + 1;
    if (account.contributions >= 1 && !account.badges.includes("First Contributor"))
        account.badges.push("First Contributor");
    if (account.contributions >= 10 && !account.badges.includes("Community Champion"))
        account.badges.push("Community Champion");
    await saveRecord("rewardAccounts", rewardAccounts, userId, account);
    await recordAudit(userId, "contribution.created", "contribution", contributionType, { contributionType, pointsAwarded: points });
    return points;
}
async function recordAudit(actorUserId, action, entity, entityId, details = {}) {
    const actor = users.get(actorUserId);
    const log = {
        id: randomUUID(),
        actorUserId,
        actorEmail: actor?.email ?? "unknown",
        action,
        entity,
        entityId,
        createdAt: new Date().toISOString(),
        details
    };
    await saveRecord("auditLogs", auditLogs, log.id, log);
    return log;
}
async function deleteUserPrivateRecords(collectionName, records, userId) {
    const ownedRecords = await loadMatchingRecords(collectionName, records, "userId", userId);
    await Promise.all(ownedRecords.map((record) => deleteRecord(collectionName, records, record.id)));
}
async function anonymizeUserContributions(userId) {
    const [userPriceReports, userAvailabilityReports, userStations, userAuditLogs, userPriceConfirmations] = await Promise.all([
        loadMatchingRecords("priceReports", priceReports, "userId", userId),
        loadMatchingRecords("availabilityReports", availabilityReports, "userId", userId),
        loadMatchingRecords("stations", stations, "createdBy", userId),
        loadMatchingRecords("auditLogs", auditLogs, "actorUserId", userId),
        loadMatchingRecords("priceConfirmations", priceConfirmations, "userId", userId)
    ]);
    await Promise.all([
        ...userPriceReports.map((report) => saveRecord("priceReports", priceReports, report.id, { ...report, userId: "deleted-account" })),
        ...userAvailabilityReports.map((report) => saveRecord("availabilityReports", availabilityReports, report.id, { ...report, userId: "deleted-account" })),
        ...userStations.map((station) => saveRecord("stations", stations, station.id, { ...station, createdBy: "deleted-account" })),
        ...userPriceConfirmations.map((confirmation) => saveRecord("priceConfirmations", priceConfirmations, confirmation.id, {
            ...confirmation,
            userId: "deleted-account"
        })),
        ...userAuditLogs.map((log) => saveRecord("auditLogs", auditLogs, log.id, {
            ...log,
            actorUserId: "deleted-account",
            actorEmail: "Deleted user"
        }))
    ]);
}
async function deleteUserPrivateData(userId) {
    const [userVehicles, rewardAccountRecord] = await Promise.all([
        loadOwnedRecords("vehicles", vehicles, userId),
        loadRecord("rewardAccounts", rewardAccounts, userId)
    ]);
    await Promise.all([
        ...userVehicles.map((vehicle) => deleteRecord("vehicles", vehicles, vehicle.id)),
        deleteUserPrivateRecords("trips", trips, userId),
        deleteUserPrivateRecords("refuels", refuels, userId),
        deleteUserPrivateRecords("redemptions", redemptions, userId),
        deleteUserPrivateRecords("notificationSubscriptions", notificationSubscriptions, userId),
        deleteUserPrivateRecords("notifications", notifications, userId),
        ...(rewardAccountRecord ? [deleteRecord("rewardAccounts", rewardAccounts, userId)] : [])
    ]);
}
async function sendPriceAlerts(report) {
    if (report.status !== "approved" || !report.verified)
        return;
    const station = await loadRecord("stations", stations, report.stationId);
    if (!station?.verified)
        return;
    const existingNotifications = await loadMatchingRecords("notifications", notifications, "priceReportId", report.id);
    const notifiedUsers = new Set(existingNotifications.map((notification) => notification.userId));
    const subscriptions = await loadMatchingRecords("notificationSubscriptions", notificationSubscriptions, "stationId", report.stationId);
    for (const subscription of subscriptions) {
        const matchesPrice = (subscription.condition ?? "below") === "above"
            ? report.price >= subscription.maxPrice
            : report.price <= subscription.maxPrice;
        if (subscription.stationId !== report.stationId || subscription.fuelType.toLowerCase() !== report.fuelType.toLowerCase() || !matchesPrice || notifiedUsers.has(subscription.userId))
            continue;
        const notification = {
            id: randomUUID(),
            userId: subscription.userId,
            title: "Fuel price alert",
            message: `${report.fuelType} at ${station.name} was reported at ${report.price.toFixed(2)}.`,
            stationId: station.id,
            priceReportId: report.id,
            createdAt: new Date().toISOString(),
            read: false
        };
        await saveRecord("notifications", notifications, notification.id, notification);
        notifiedUsers.add(subscription.userId);
        if (firebase && subscription.fcmToken) {
            void firebase.messaging.send({
                token: subscription.fcmToken,
                notification: { title: notification.title, body: notification.message },
                data: { stationId: station.id, priceReportId: report.id }
            }).catch(() => undefined);
        }
    }
}
function distanceKm(a, b) {
    const radians = (degrees) => degrees * Math.PI / 180;
    const deltaLat = radians(b.latitude - a.latitude);
    const deltaLon = radians(b.longitude - a.longitude);
    const h = Math.sin(deltaLat / 2) ** 2 + Math.cos(radians(a.latitude)) * Math.cos(radians(b.latitude)) * Math.sin(deltaLon / 2) ** 2;
    return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}
async function routeDistance(origin, destination) {
    const key = process.env.GOOGLE_MAPS_API_KEY;
    if (!key)
        return distanceKm(origin, destination) * 1.25;
    const response = await fetch(`https://routes.googleapis.com/directions/v2:computeRoutes?key=${encodeURIComponent(key)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Goog-FieldMask": "routes.distanceMeters" },
        body: JSON.stringify({
            origin: { location: { latLng: { latitude: origin.latitude, longitude: origin.longitude } } },
            destination: { location: { latLng: { latitude: destination.latitude, longitude: destination.longitude } } },
            travelMode: "DRIVE"
        })
    });
    if (!response.ok)
        throw new Error("Google Routes API request failed");
    const result = await response.json();
    const distanceMeters = result.routes?.[0]?.distanceMeters;
    if (!distanceMeters)
        throw new Error("No route found for the requested locations");
    return distanceMeters / 1000;
}
function latestPrice(stationId, fuelType) {
    return [...priceReports.values()]
        .filter((report) => report.stationId === stationId && report.fuelType.toLowerCase() === fuelType.toLowerCase() && report.verified && report.status === "approved")
        .sort((a, b) => b.reportedAt.localeCompare(a.reportedAt))[0]?.price;
}
app.get("/health", (_req, res) => res.json({ status: "ok", persistence: firebase ? "firestore" : "memory" }));
app.get("/api/health", (_req, res) => res.json({ status: "ok", persistence: firebase ? "firestore" : "memory" }));
app.get("/", (_req, res) => res.json({ name: "PetroVision API", status: "ok", health: "/health", message: "Use the documented /api endpoints for API operations." }));
app.post("/api/auth/register", async (req, res) => {
    const input = validate(z.object({ email: z.email(), password: z.string(), displayName: z.string().min(1).max(100) }), req.body);
    if (!validatePassword(input.password).valid)
        return res.status(400).json({ error: PASSWORD_POLICY_MESSAGE });
    const email = input.email.toLowerCase();
    const user = { id: randomUUID(), email, displayName: input.displayName, role: "user", passwordHash: await bcrypt.hash(input.password, 10), suspended: false, createdAt: new Date().toISOString() };
    if (!(await createUser(user)))
        return res.status(409).json({ error: "Email already registered" });
    await rewardAccount(user.id);
    await awardContribution(user.id, "signup");
    const tokens = await issueTokens(user);
    return respondWithSession(res, user, tokens, 201);
});
app.post("/api/auth/login", async (req, res) => {
    const input = validate(z.object({ email: z.email(), password: z.string().min(1) }), req.body);
    const user = await findUserByEmail(input.email.toLowerCase());
    if (!user || user.suspended || !(await bcrypt.compare(input.password, user.passwordHash)))
        return res.status(401).json({ error: "Invalid email or password" });
    return respondWithSession(res, user, await issueTokens(user));
});
app.post("/api/auth/refresh", async (req, res) => {
    const refreshToken = getCookie(req, refreshCookieName);
    if (!refreshToken)
        return res.status(401).json({ error: "Refresh token required" });
    let payload;
    try {
        payload = jwt.verify(refreshToken, jwtSecret);
    }
    catch {
        return res.status(401).json({ error: "Invalid or expired refresh token" });
    }
    if (payload.kind !== "refresh" || typeof payload.sub !== "string" || typeof payload.sid !== "string" || (await getSessionOwner(payload.sid)) !== payload.sub) {
        return res.status(401).json({ error: "Invalid refresh token" });
    }
    const user = await getUser(payload.sub);
    if (!user || user.suspended)
        return res.status(401).json({ error: "Account unavailable" });
    await revokeSession(payload.sid);
    const tokens = await issueTokens(user);
    res.cookie(refreshCookieName, tokens.refreshToken, refreshCookieOptions);
    return res.json({ accessToken: tokens.accessToken });
});
app.post("/api/auth/logout", authenticate, async (req, res) => {
    await revokeSession(req.auth.sessionId);
    res.clearCookie(refreshCookieName, refreshCookieOptions);
    return res.status(204).end();
});
app.get("/api/users/me", authenticate, async (req, res) => {
    const user = await getUser(req.auth.userId);
    return user ? res.json(publicUser(user)) : res.status(404).json({ error: "User not found" });
});
app.put("/api/users/me", authenticate, async (req, res) => {
    const input = validate(z.object({ displayName: z.string().min(1).max(100).optional(), email: z.email().optional() }).refine((data) => Object.keys(data).length > 0), req.body);
    const user = await getUser(req.auth.userId);
    if (!user)
        return res.status(404).json({ error: "User not found" });
    if (input.email)
        user.email = input.email.toLowerCase();
    if (input.displayName)
        user.displayName = input.displayName;
    await saveUser(user);
    return res.json(publicUser(user));
});
app.get("/api/users/me/reports", authenticate, async (req, res) => {
    const userId = req.auth.userId;
    const [userPriceReports, userAvailabilityReports] = await Promise.all([
        loadMatchingRecords("priceReports", priceReports, "userId", userId),
        loadMatchingRecords("availabilityReports", availabilityReports, "userId", userId),
        loadCollection("stations", stations, true)
    ]);
    const reports = [
        ...userPriceReports.map((report) => ({
            id: report.id,
            type: "Fuel price",
            stationName: stations.get(report.stationId)?.name ?? "Station",
            fuelType: report.fuelType,
            price: report.price,
            status: report.status,
            reportedAt: report.reportedAt
        })),
        ...userAvailabilityReports.map((report) => ({
            id: report.id,
            type: "Availability",
            stationName: stations.get(report.stationId)?.name ?? "Station",
            fuelType: report.fuelType,
            status: report.reviewStatus ?? "pending",
            reportedAt: report.reportedAt
        }))
    ].sort((a, b) => b.reportedAt.localeCompare(a.reportedAt));
    return res.json(reports);
});
app.post("/api/users/me/password", authenticate, async (req, res) => {
    const input = validate(z.object({
        currentPassword: z.string().min(1),
        newPassword: z.string()
    }), req.body);
    if (!validatePassword(input.newPassword).valid)
        return res.status(400).json({ error: PASSWORD_POLICY_MESSAGE });
    const user = await getUser(req.auth.userId);
    if (!user)
        return res.status(404).json({ error: "User not found" });
    if (!(await bcrypt.compare(input.currentPassword, user.passwordHash))) {
        return res.status(400).json({ error: "Current password is incorrect" });
    }
    user.passwordHash = await bcrypt.hash(input.newPassword, 10);
    await saveUser(user);
    await revokeUserSessions(user.id);
    return res.status(204).end();
});
app.delete("/api/users/me", authenticate, async (req, res) => {
    const input = validate(z.object({
        currentPassword: z.string().min(1),
        confirmation: z.literal("DELETE")
    }), req.body);
    const user = await getUser(req.auth.userId);
    if (!user)
        return res.status(404).json({ error: "User not found" });
    if (!(await bcrypt.compare(input.currentPassword, user.passwordHash))) {
        return res.status(400).json({ error: "Password is incorrect" });
    }
    await anonymizeUserContributions(user.id);
    await deleteUserPrivateData(user.id);
    if (!(await deleteUserAccount(user.id)))
        return res.status(404).json({ error: "User not found" });
    return res.status(204).end();
});
app.get("/api/admin/users", authenticate, requireAdmin, async (_req, res) => {
    const allUsers = await getAllUsers();
    const result = await Promise.all(allUsers.map(async (user) => ({
        ...publicUser(user),
        points: (await rewardAccount(user.id)).points
    })));
    return res.json(result);
});
app.put("/api/admin/users/:id/role", authenticate, requireAdmin, async (req, res) => {
    const input = validate(z.object({ role: z.enum(["user", "admin"]), suspended: z.boolean().optional() }), req.body);
    const user = await getUser(routeId(req));
    if (!user)
        return res.status(404).json({ error: "User not found" });
    const previousRole = user.role;
    user.role = input.role;
    if (input.suspended !== undefined)
        user.suspended = input.suspended;
    await saveUser(user);
    await recordAudit(req.auth.userId, "user.access-updated", "user", user.id, { previousRole, role: user.role, suspended: user.suspended });
    return res.json(publicUser(user));
});
app.get("/api/vehicles", authenticate, async (req, res) => {
    return res.json(await loadOwnedRecords("vehicles", vehicles, req.auth.userId));
});
app.post("/api/vehicles", authenticate, async (req, res) => {
    const input = validate(z.object({ make: z.string().min(1), model: z.string().min(1), year: z.number().int().min(1886).max(new Date().getFullYear() + 1), fuelType: z.string().min(1), fuelEfficiency: z.number().positive() }), req.body);
    const vehicle = { id: randomUUID(), ownerId: req.auth.userId, ...input };
    await saveRecord("vehicles", vehicles, vehicle.id, vehicle);
    await awardContribution(req.auth.userId, "new-vehicle");
    return res.status(201).json(vehicle);
});
app.put("/api/vehicles/:id", authenticate, async (req, res) => {
    const input = validate(z.object({ make: z.string().min(1).optional(), model: z.string().min(1).optional(), year: z.number().int().min(1886).optional(), fuelType: z.string().min(1).optional(), fuelEfficiency: z.number().positive().optional() }).refine((data) => Object.keys(data).length > 0), req.body);
    const vehicle = await loadRecord("vehicles", vehicles, routeId(req));
    if (!vehicle || vehicle.ownerId !== req.auth.userId)
        return res.status(404).json({ error: "Vehicle not found" });
    Object.assign(vehicle, input);
    await saveRecord("vehicles", vehicles, vehicle.id, vehicle);
    return res.json(vehicle);
});
app.delete("/api/vehicles/:id", authenticate, async (req, res) => {
    const vehicle = await loadRecord("vehicles", vehicles, routeId(req));
    if (!vehicle || vehicle.ownerId !== req.auth.userId)
        return res.status(404).json({ error: "Vehicle not found" });
    await deleteRecord("vehicles", vehicles, vehicle.id);
    return res.status(204).end();
});
app.get("/api/stations/nearby", authenticate, async (req, res) => {
    const input = validate(z.object({ lat: z.coerce.number().min(-90).max(90), lng: z.coerce.number().min(-180).max(180), radius: z.coerce.number().positive().max(500).default(25) }), req.query);
    await Promise.all([
        loadCollection("stations", stations, true),
        loadCollection("priceReports", priceReports),
        loadCollection("availabilityReports", availabilityReports)
    ]);
    const origin = { latitude: input.lat, longitude: input.lng };
    const nearby = [...stations.values()].filter((station) => station.verified).map((station) => ({
        ...station,
        distanceKm: distanceKm(origin, station),
        priceReports: [...priceReports.values()].filter((report) => report.stationId === station.id && report.status === "approved" && report.verified).sort((a, b) => b.reportedAt.localeCompare(a.reportedAt)),
        availabilityReports: [...availabilityReports.values()].filter((report) => report.stationId === station.id && report.reviewStatus === "approved").sort((a, b) => b.reportedAt.localeCompare(a.reportedAt))
    }))
        .filter((station) => station.distanceKm <= input.radius).sort((a, b) => a.distanceKm - b.distanceKm);
    return res.json(nearby);
});
app.get("/api/stations", authenticate, async (_req, res) => {
    await Promise.all([
        loadCollection("stations", stations, true),
        loadCollection("priceReports", priceReports),
        loadCollection("availabilityReports", availabilityReports)
    ]);
    return res.json([...stations.values()].filter((station) => station.verified).map((station) => ({
        ...station,
        priceReports: [...priceReports.values()].filter((report) => report.stationId === station.id && report.status === "approved" && report.verified).sort((a, b) => b.reportedAt.localeCompare(a.reportedAt)),
        availabilityReports: [...availabilityReports.values()].filter((report) => report.stationId === station.id && report.reviewStatus === "approved").sort((a, b) => b.reportedAt.localeCompare(a.reportedAt))
    })));
});
app.get("/api/public/stations", async (_req, res) => {
    await Promise.all([
        loadCollection("stations", stations, true),
        loadCollection("priceReports", priceReports),
        loadCollection("availabilityReports", availabilityReports)
    ]);
    return res.json([...stations.values()].filter((station) => station.verified).map((station) => {
        const latestPrices = new Map();
        [...priceReports.values()]
            .filter((report) => report.stationId === station.id && report.status === "approved" && report.verified)
            .sort((a, b) => b.reportedAt.localeCompare(a.reportedAt))
            .forEach((report) => {
            if (!latestPrices.has(report.fuelType))
                latestPrices.set(report.fuelType, report);
        });
        return {
            id: station.id,
            name: station.name,
            address: station.address,
            latitude: station.latitude,
            longitude: station.longitude,
            verified: station.verified,
            priceReports: [...latestPrices.values()]
                .map(({ id, stationId, fuelType, price, reportedAt, verified, confirmationCount }) => ({
                id,
                stationId,
                fuelType,
                price,
                reportedAt,
                verified,
                confirmationCount: Number.isSafeInteger(confirmationCount) && Number(confirmationCount) > 0 ? confirmationCount : 0
            })),
            availabilityReports: [...availabilityReports.values()]
                .filter((report) => report.stationId === station.id && report.reviewStatus === "approved")
                .sort((a, b) => b.reportedAt.localeCompare(a.reportedAt))
                .map(({ id, stationId, fuelType, status, available, reportedAt }) => ({ id, stationId, fuelType, status, available, reportedAt }))
        };
    }));
});
app.get("/api/stations/:id", authenticate, async (req, res) => {
    const station = await loadRecord("stations", stations, routeId(req));
    if (!station || !station.verified)
        return res.status(404).json({ error: "Station not found" });
    const [stationPriceReports, stationAvailabilityReports] = await Promise.all([
        loadMatchingRecords("priceReports", priceReports, "stationId", station.id),
        loadMatchingRecords("availabilityReports", availabilityReports, "stationId", station.id)
    ]);
    return res.json({
        ...station,
        priceReports: stationPriceReports.filter((report) => report.status === "approved" && report.verified),
        availability: stationAvailabilityReports.filter((report) => report.reviewStatus === "approved")
    });
});
app.post("/api/stations", authenticate, async (req, res) => {
    const input = validate(z.object({ name: z.string().min(1), address: z.string().min(1), latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180) }), req.body);
    const station = { id: randomUUID(), ...input, verified: false, createdBy: req.auth.userId };
    await saveRecord("stations", stations, station.id, station);
    const pointsAwarded = await awardContribution(req.auth.userId, "station-suggestion");
    await recordAudit(req.auth.userId, "station.suggested", "station", station.id, { stationId: station.id, pointsAwarded });
    return res.status(201).json(station);
});
app.post("/api/stations/:id/price-reports", authenticate, async (req, res) => {
    const stationId = routeId(req);
    if (!(await loadRecord("stations", stations, stationId)))
        return res.status(404).json({ error: "Station not found" });
    const input = validate(z.object({ fuelType: z.string().min(1), price: z.number().positive() }), req.body);
    const report = { id: randomUUID(), stationId, userId: req.auth.userId, ...input, reportedAt: new Date().toISOString(), verified: false, status: "pending" };
    await saveRecord("priceReports", priceReports, report.id, report);
    const pointsAwarded = await awardContribution(req.auth.userId, "price-report");
    await recordAudit(req.auth.userId, "price-report.submitted", "price-report", report.id, { stationId: report.stationId, status: report.status, pointsAwarded });
    return res.status(201).json(report);
});
app.post("/api/price-reports/:id/confirm", authenticate, async (req, res) => {
    const reportId = routeId(req);
    const userId = req.auth.userId;
    const confirmationId = createHash("sha256").update(`${reportId}:${userId}`).digest("hex");
    if (!firebase) {
        const report = priceReports.get(reportId);
        if (!report || report.status !== "approved" || !report.verified) {
            return res.status(404).json({ error: "Approved price report not found" });
        }
        if (report.userId === userId)
            return res.status(403).json({ error: "You cannot confirm your own report" });
        const alreadyConfirmed = priceConfirmations.has(confirmationId);
        const currentCount = Number.isSafeInteger(report.confirmationCount) && Number(report.confirmationCount) > 0
            ? Number(report.confirmationCount)
            : 0;
        if (!alreadyConfirmed) {
            priceConfirmations.set(confirmationId, { id: confirmationId, reportId, userId, confirmedAt: new Date().toISOString() });
            report.confirmationCount = currentCount + 1;
        }
        return res.json({ confirmationCount: alreadyConfirmed ? currentCount : currentCount + 1, alreadyConfirmed });
    }
    const reportRef = firebase.firestore.collection("priceReports").doc(reportId);
    const confirmationRef = firebase.firestore.collection("priceConfirmations").doc(confirmationId);
    const result = await firebase.firestore.runTransaction(async (transaction) => {
        const [reportSnapshot, confirmationSnapshot] = await Promise.all([
            transaction.get(reportRef),
            transaction.get(confirmationRef)
        ]);
        if (!reportSnapshot.exists)
            return { status: "missing", confirmationCount: 0 };
        const report = reportSnapshot.data();
        if (report.status !== "approved" || !report.verified)
            return { status: "missing", confirmationCount: 0 };
        if (report.userId === userId)
            return { status: "own-report", confirmationCount: 0 };
        const currentCount = Number.isSafeInteger(report.confirmationCount) && Number(report.confirmationCount) > 0
            ? Number(report.confirmationCount)
            : 0;
        if (confirmationSnapshot.exists)
            return { status: "already-confirmed", confirmationCount: currentCount };
        const confirmationCount = currentCount + 1;
        transaction.create(confirmationRef, { id: confirmationId, reportId, userId, confirmedAt: new Date().toISOString() });
        transaction.update(reportRef, { confirmationCount });
        return { status: "confirmed", confirmationCount };
    });
    if (result.status === "missing")
        return res.status(404).json({ error: "Approved price report not found" });
    if (result.status === "own-report")
        return res.status(403).json({ error: "You cannot confirm your own report" });
    return res.json({
        confirmationCount: result.confirmationCount,
        alreadyConfirmed: result.status === "already-confirmed"
    });
});
app.get("/api/stations/:id/price-reports", authenticate, async (req, res) => {
    const station = await loadRecord("stations", stations, routeId(req));
    if (!station || !station.verified)
        return res.status(404).json({ error: "Station not found" });
    const reports = await loadMatchingRecords("priceReports", priceReports, "stationId", routeId(req));
    return res.json(reports.filter((report) => report.status === "approved" && report.verified).sort((a, b) => b.reportedAt.localeCompare(a.reportedAt)));
});
app.put("/api/price-reports/:id/verify", authenticate, requireAdmin, async (req, res) => {
    const report = await loadRecord("priceReports", priceReports, routeId(req));
    if (!report)
        return res.status(404).json({ error: "Price report not found" });
    report.verified = validate(z.object({ verified: z.boolean() }), req.body).verified;
    report.status = report.verified ? "approved" : "rejected";
    await saveRecord("priceReports", priceReports, report.id, report);
    await recordAudit(req.auth.userId, report.verified ? "price-report.approved" : "price-report.rejected", "price-report", report.id, { stationId: report.stationId, status: report.status });
    if (report.verified)
        await sendPriceAlerts(report);
    return res.json(report);
});
app.post("/api/stations/:id/availability", authenticate, async (req, res) => {
    const stationId = routeId(req);
    if (!(await loadRecord("stations", stations, stationId)))
        return res.status(404).json({ error: "Station not found" });
    const input = validate(z.object({
        fuelType: z.string().min(1),
        available: z.boolean().optional(),
        status: z.enum(["In Stock", "Low Stock", "Out of Stock"]).optional()
    }).refine((data) => data.available !== undefined || data.status !== undefined), req.body);
    const report = {
        id: randomUUID(),
        stationId,
        userId: req.auth.userId,
        fuelType: input.fuelType,
        available: input.status ? input.status !== "Out of Stock" : input.available,
        ...(input.status ? { status: input.status } : {}),
        reviewStatus: "pending",
        reportedAt: new Date().toISOString()
    };
    await saveRecord("availabilityReports", availabilityReports, report.id, report);
    const pointsAwarded = await awardContribution(req.auth.userId, "availability-report");
    await recordAudit(req.auth.userId, "availability-report.submitted", "availability-report", report.id, { stationId: report.stationId, pointsAwarded });
    return res.status(201).json(report);
});
app.get("/api/admin/availability-reports", authenticate, requireAdmin, async (_req, res) => {
    await getAllUsers();
    await Promise.all([
        loadCollection("availabilityReports", availabilityReports),
        loadCollection("stations", stations, true)
    ]);
    const reports = [...availabilityReports.values()]
        .sort((a, b) => b.reportedAt.localeCompare(a.reportedAt))
        .map((report) => ({
        ...report,
        reviewStatus: report.reviewStatus ?? "pending",
        station: stations.get(report.stationId),
        contributor: users.has(report.userId) ? publicUser(users.get(report.userId)) : undefined
    }));
    return res.json(reports);
});
app.put("/api/admin/availability-reports/:id/status", authenticate, requireAdmin, async (req, res) => {
    const input = validate(z.object({ status: z.enum(["approved", "rejected"]) }), req.body);
    const report = await loadRecord("availabilityReports", availabilityReports, routeId(req));
    if (!report)
        return res.status(404).json({ error: "Availability report not found" });
    report.reviewStatus = input.status;
    await saveRecord("availabilityReports", availabilityReports, report.id, report);
    await recordAudit(req.auth.userId, `availability-report.${input.status}`, "availability-report", report.id, {
        stationId: report.stationId,
        status: report.reviewStatus
    });
    return res.json(report);
});
const estimateSchema = z.object({ origin: pointSchema, destination: pointSchema, vehicleId: z.string(), fuelType: z.string().optional() });
async function estimate(req, res) {
    const input = validate(estimateSchema, req.body);
    const vehicle = await loadRecord("vehicles", vehicles, input.vehicleId);
    if (!vehicle || vehicle.ownerId !== req.auth.userId)
        return res.status(404).json({ error: "Vehicle not found" });
    await Promise.all([
        loadCollection("stations", stations, true),
        loadCollection("priceReports", priceReports)
    ]);
    const distance = await routeDistance(input.origin, input.destination);
    const fuelType = input.fuelType ?? vehicle.fuelType;
    const prices = [...stations.keys()].map((stationId) => latestPrice(stationId, fuelType)).filter((price) => price !== undefined);
    const avgPrice = prices.length ? prices.reduce((sum, price) => sum + price, 0) / prices.length : 60;
    const litres = distance / vehicle.fuelEfficiency;
    return res.json({ distanceKm: Math.round(distance * 100) / 100, fuelType, fuelLitres: Math.round(litres * 100) / 100, pricePerLitre: avgPrice, estimatedFuelCost: Math.round(litres * avgPrice * 100) / 100, source: process.env.GOOGLE_MAPS_API_KEY ? "google-routes" : "straight-line-estimate" });
}
app.post("/api/trips/estimate", authenticate, (req, res, next) => { void estimate(req, res).catch(next); });
app.post("/api/trips", authenticate, async (req, res) => {
    const input = validate(estimateSchema, req.body);
    const vehicle = await loadRecord("vehicles", vehicles, input.vehicleId);
    if (!vehicle || vehicle.ownerId !== req.auth.userId)
        return res.status(404).json({ error: "Vehicle not found" });
    await Promise.all([
        loadCollection("stations", stations, true),
        loadCollection("priceReports", priceReports)
    ]);
    const distance = await routeDistance(input.origin, input.destination);
    const fuelType = input.fuelType ?? vehicle.fuelType;
    const fuelPrices = [...stations.keys()].map((stationId) => latestPrice(stationId, fuelType)).filter((price) => price !== undefined);
    const avgPrice = fuelPrices.length ? fuelPrices.reduce((sum, price) => sum + price, 0) / fuelPrices.length : 60;
    const trip = { id: randomUUID(), userId: req.auth.userId, vehicleId: vehicle.id, origin: input.origin, destination: input.destination, distanceKm: Math.round(distance * 100) / 100, estimatedFuelCost: Math.round(distance / vehicle.fuelEfficiency * avgPrice * 100) / 100, createdAt: new Date().toISOString() };
    trips.set(trip.id, trip);
    await awardContribution(req.auth.userId, "trip-log");
    return res.status(201).json(trip);
});
app.get("/api/trips", authenticate, (req, res) => res.json([...trips.values()].filter((trip) => trip.userId === req.auth.userId)));
app.get("/api/trips/:id", authenticate, (req, res) => {
    const trip = trips.get(routeId(req));
    if (!trip || trip.userId !== req.auth.userId)
        return res.status(404).json({ error: "Trip not found" });
    return res.json(trip);
});
app.post("/api/refuels", authenticate, async (req, res) => {
    const input = validate(z.object({ stationId: z.string().optional(), amountLitres: z.number().positive(), totalCost: z.number().positive(), fuelType: z.string().min(1), occurredAt: z.iso.datetime().optional() }), req.body);
    if (input.stationId && !(await loadRecord("stations", stations, input.stationId)))
        return res.status(404).json({ error: "Station not found" });
    const refuel = { id: randomUUID(), userId: req.auth.userId, ...input, occurredAt: input.occurredAt ?? new Date().toISOString() };
    refuels.set(refuel.id, refuel);
    await awardContribution(req.auth.userId, "refuel-log");
    return res.status(201).json(refuel);
});
app.get("/api/refuels", authenticate, (req, res) => {
    const ownRefuels = [...refuels.values()].filter((refuel) => refuel.userId === req.auth.userId);
    const month = new Date().toISOString().slice(0, 7);
    const monthlySpend = ownRefuels.filter((refuel) => refuel.occurredAt.startsWith(month)).reduce((sum, refuel) => sum + refuel.totalCost, 0);
    return res.json({ records: ownRefuels.sort((a, b) => b.occurredAt.localeCompare(a.occurredAt)), monthlySpend: Math.round(monthlySpend * 100) / 100, currency: "USD" });
});
app.get("/api/rewards/me", authenticate, async (req, res) => res.json(await rewardAccount(req.auth.userId)));
app.get("/api/rewards/rules", authenticate, async (_req, res) => res.json(await loadCollection("rewardRules", rewardRules, true)));
app.get("/api/rewards/leaderboard", authenticate, async (_req, res) => {
    await getAllUsers();
    await loadCollection("rewardAccounts", rewardAccounts);
    const leaderboard = [...rewardAccounts.values()]
        .map((account) => {
        const user = users.get(account.userId);
        return user ? { user: publicUser(user), points: account.points, contributions: account.contributions } : null;
    })
        .filter((entry) => entry !== null)
        .sort((a, b) => b.points - a.points);
    return res.json(leaderboard);
});
app.get("/api/rewards/activity", authenticate, async (req, res) => {
    await loadCollection("auditLogs", auditLogs);
    const activity = [...auditLogs.values()]
        .filter((log) => log.actorUserId === req.auth.userId && log.action === "contribution.created" && Number(log.details.pointsAwarded) > 0)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((log) => ({ id: log.id, reason: log.details.contributionType, amount: log.details.pointsAwarded, date: log.createdAt }));
    return res.json(activity);
});
app.get("/api/rewards/catalog", authenticate, async (_req, res) => {
    const catalog = await loadCollection("rewards", rewards, true);
    return res.json(catalog.filter((reward) => reward.active));
});
app.post("/api/rewards/redeem", authenticate, async (req, res) => {
    const input = validate(z.object({ rewardId: z.string().min(1) }), req.body);
    const reward = await loadRecord("rewards", rewards, input.rewardId);
    if (!reward || !reward.active)
        return res.status(404).json({ error: "Reward not found" });
    const account = await rewardAccount(req.auth.userId);
    if (account.points < reward.pointsCost)
        return res.status(400).json({ error: "Not enough points", pointsRequired: reward.pointsCost, pointsAvailable: account.points });
    account.points -= reward.pointsCost;
    const redemption = { id: randomUUID(), userId: req.auth.userId, rewardId: reward.id, pointsSpent: reward.pointsCost, redeemedAt: new Date().toISOString() };
    await saveRecord("rewardAccounts", rewardAccounts, account.userId, account);
    await saveRecord("redemptions", redemptions, redemption.id, redemption);
    return res.status(201).json({ redemption, reward, pointsRemaining: account.points });
});
app.get("/api/notifications", authenticate, async (req, res) => {
    const [userNotifications] = await Promise.all([
        loadMatchingRecords("notifications", notifications, "userId", req.auth.userId),
        loadCollection("priceReports", priceReports),
        loadCollection("stations", stations, true)
    ]);
    const ownNotifications = userNotifications
        .filter((notification) => {
        const report = priceReports.get(notification.priceReportId);
        return report?.status === "approved" && report.verified && stations.get(notification.stationId)?.verified;
    })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return res.json({ notifications: ownNotifications, unreadCount: ownNotifications.filter((notification) => !notification.read).length });
});
app.post("/api/notifications/subscribe", authenticate, async (req, res) => {
    const input = validate(z.object({
        stationId: z.string().min(1),
        fuelType: z.string().min(1),
        maxPrice: z.number().positive(),
        condition: z.enum(["below", "above"]).default("below"),
        fcmToken: z.string().min(1).optional()
    }), req.body);
    const station = await loadRecord("stations", stations, input.stationId);
    if (!station?.verified)
        return res.status(404).json({ error: "Station not found" });
    const userSubscriptions = await loadMatchingRecords("notificationSubscriptions", notificationSubscriptions, "userId", req.auth.userId);
    const existing = userSubscriptions.find((subscription) => subscription.userId === req.auth.userId
        && subscription.stationId === input.stationId
        && subscription.fuelType.toLowerCase() === input.fuelType.toLowerCase()
        && (subscription.condition ?? "below") === input.condition);
    const subscription = { id: existing?.id ?? randomUUID(), userId: req.auth.userId, ...input };
    await saveRecord("notificationSubscriptions", notificationSubscriptions, subscription.id, subscription);
    if (!existing)
        await awardContribution(req.auth.userId, "new-alert");
    const { fcmToken: _fcmToken, ...safeSubscription } = subscription;
    return res.status(existing ? 200 : 201).json(safeSubscription);
});
app.get("/api/notifications/subscriptions", authenticate, async (req, res) => {
    return res.json((await loadMatchingRecords("notificationSubscriptions", notificationSubscriptions, "userId", req.auth.userId))
        .map(({ fcmToken: _fcmToken, ...subscription }) => subscription));
});
app.delete("/api/notifications/subscriptions/:id", authenticate, async (req, res) => {
    const subscription = await loadRecord("notificationSubscriptions", notificationSubscriptions, routeId(req));
    if (!subscription || subscription.userId !== req.auth.userId)
        return res.status(404).json({ error: "Alert not found" });
    await deleteRecord("notificationSubscriptions", notificationSubscriptions, subscription.id);
    return res.status(204).end();
});
app.get("/api/admin/dashboard", authenticate, requireAdmin, async (_req, res) => {
    await getAllUsers();
    await Promise.all([
        loadCollection("rewardAccounts", rewardAccounts),
        loadCollection("priceReports", priceReports),
        loadCollection("availabilityReports", availabilityReports),
        loadCollection("stations", stations, true)
    ]);
    const topContributors = [...rewardAccounts.values()]
        .filter((account) => account.contributions > 0)
        .sort((a, b) => b.contributions - a.contributions)
        .flatMap((account) => {
        const user = users.get(account.userId);
        return user ? [{ user: publicUser(user), contributions: account.contributions, points: account.points }] : [];
    })
        .slice(0, 10);
    const reports = [...priceReports.values()];
    const stationReports = [...availabilityReports.values()];
    return res.json({
        activeStations: [...stations.values()].filter((station) => station.verified).length,
        pendingReports: reports.filter((report) => report.status === "pending").length
            + stationReports.filter((report) => (report.reviewStatus ?? "pending") === "pending").length,
        flaggedReports: reports.filter((report) => report.status === "rejected").length
            + stationReports.filter((report) => report.reviewStatus === "rejected").length,
        topContributors
    });
});
app.get("/api/admin/stations", authenticate, requireAdmin, async (_req, res) => {
    await Promise.all([
        loadCollection("stations", stations, true),
        loadCollection("priceReports", priceReports),
        loadCollection("availabilityReports", availabilityReports)
    ]);
    return res.json([...stations.values()].map((station) => ({
        ...station,
        priceReports: [...priceReports.values()]
            .filter((report) => report.stationId === station.id)
            .sort((a, b) => b.reportedAt.localeCompare(a.reportedAt)),
        availabilityReports: [...availabilityReports.values()]
            .filter((report) => report.stationId === station.id)
            .sort((a, b) => b.reportedAt.localeCompare(a.reportedAt))
    })));
});
app.get("/api/admin/reports", authenticate, requireAdmin, async (req, res) => {
    await getAllUsers();
    await Promise.all([
        loadCollection("priceReports", priceReports),
        loadCollection("stations", stations, true)
    ]);
    const filters = validate(z.object({ status: z.enum(["pending", "approved", "rejected"]).optional(), stationId: z.string().optional() }), req.query);
    const result = [...priceReports.values()]
        .filter((report) => !filters.status || report.status === filters.status)
        .filter((report) => !filters.stationId || report.stationId === filters.stationId)
        .sort((a, b) => b.reportedAt.localeCompare(a.reportedAt))
        .map((report) => ({ ...report, station: stations.get(report.stationId), contributor: users.has(report.userId) ? publicUser(users.get(report.userId)) : undefined }));
    return res.json(result);
});
app.put("/api/admin/reports/:id/status", authenticate, requireAdmin, async (req, res) => {
    const input = validate(z.object({ status: z.enum(["approved", "rejected"]) }), req.body);
    const report = await loadRecord("priceReports", priceReports, routeId(req));
    if (!report)
        return res.status(404).json({ error: "Price report not found" });
    report.status = input.status;
    report.verified = input.status === "approved";
    await saveRecord("priceReports", priceReports, report.id, report);
    await recordAudit(req.auth.userId, `price-report.${input.status}`, "price-report", report.id, { stationId: report.stationId, status: report.status });
    if (report.verified)
        await sendPriceAlerts(report);
    return res.json(report);
});
app.get("/api/admin/station-logs", authenticate, requireAdmin, async (req, res) => {
    await loadCollection("auditLogs", auditLogs);
    const filters = validate(z.object({ stationId: z.string().optional() }), req.query);
    const logs = [...auditLogs.values()]
        .filter((log) => !filters.stationId || log.entityId === filters.stationId || log.details.stationId === filters.stationId)
        .filter((log) => log.entity === "station" || log.entity === "price-report" || log.entity === "availability-report")
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return res.json(logs);
});
app.get("/api/admin/audit-logs", authenticate, requireAdmin, async (req, res) => {
    await loadCollection("auditLogs", auditLogs);
    const filters = validate(z.object({ limit: z.coerce.number().int().min(1).max(200).default(50) }), req.query);
    const logs = [...auditLogs.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, filters.limit);
    return res.json(logs);
});
app.post("/api/admin/reward-adjustments", authenticate, requireAdmin, async (req, res) => {
    const input = validate(z.object({ userId: z.string().min(1), amount: z.number().int().refine((amount) => amount !== 0), reason: z.string().min(1).max(500) }), req.body);
    const user = await getUser(input.userId);
    if (!user || user.role === "admin")
        return res.status(404).json({ error: "User not found" });
    const account = await rewardAccount(user.id);
    account.points = Math.max(0, account.points + input.amount);
    await saveRecord("rewardAccounts", rewardAccounts, user.id, account);
    await recordAudit(req.auth.userId, "reward.points-adjusted", "user", user.id, { amount: input.amount, reason: input.reason });
    return res.json({ user: publicUser(user), points: account.points });
});
app.put("/api/admin/stations/:id", authenticate, requireAdmin, async (req, res) => {
    const input = validate(z.object({
        name: z.string().min(1).optional(),
        address: z.string().min(1).optional(),
        latitude: z.number().min(-90).max(90).optional(),
        longitude: z.number().min(-180).max(180).optional(),
        verified: z.boolean().optional()
    }).refine((data) => Object.keys(data).length > 0), req.body);
    const station = await loadRecord("stations", stations, routeId(req));
    if (!station)
        return res.status(404).json({ error: "Station not found" });
    const wasVerified = station.verified;
    Object.assign(station, input);
    await saveRecord("stations", stations, station.id, station);
    if (input.verified === true && !wasVerified) {
        const approvedReports = await loadMatchingRecords("priceReports", priceReports, "stationId", station.id);
        await Promise.all(approvedReports
            .filter((report) => report.status === "approved" && report.verified)
            .map(sendPriceAlerts));
    }
    const action = input.verified === true && !wasVerified
        ? "station.approved"
        : input.verified === false && wasVerified
            ? "station.unapproved"
            : "station.updated";
    await recordAudit(req.auth.userId, action, "station", station.id, input);
    return res.json(station);
});
app.delete("/api/admin/stations/:id", authenticate, requireAdmin, async (req, res) => {
    const station = await loadRecord("stations", stations, routeId(req));
    if (!station)
        return res.status(404).json({ error: "Station not found" });
    const [stationPriceReports, stationAvailabilityReports, stationSubscriptions] = await Promise.all([
        loadMatchingRecords("priceReports", priceReports, "stationId", station.id),
        loadMatchingRecords("availabilityReports", availabilityReports, "stationId", station.id),
        loadMatchingRecords("notificationSubscriptions", notificationSubscriptions, "stationId", station.id)
    ]);
    await Promise.all([
        deleteRecord("stations", stations, station.id),
        ...stationPriceReports.map((report) => deleteRecord("priceReports", priceReports, report.id)),
        ...stationAvailabilityReports.map((report) => deleteRecord("availabilityReports", availabilityReports, report.id)),
        ...stationSubscriptions.map((subscription) => deleteRecord("notificationSubscriptions", notificationSubscriptions, subscription.id))
    ]);
    await recordAudit(req.auth.userId, "station.deleted", "station", station.id, { name: station.name });
    return res.status(204).end();
});
app.get("/api/admin/rewards", authenticate, requireAdmin, async (_req, res) => res.json(await loadCollection("rewards", rewards, true)));
app.post("/api/admin/rewards", authenticate, requireAdmin, async (req, res) => {
    const input = validate(z.object({ name: z.string().min(1), description: z.string().min(1), pointsCost: z.number().int().positive(), active: z.boolean().default(true) }), req.body);
    const reward = { id: randomUUID(), ...input };
    await saveRecord("rewards", rewards, reward.id, reward);
    await recordAudit(req.auth.userId, "reward.created", "reward", reward.id, { pointsCost: reward.pointsCost });
    return res.status(201).json(reward);
});
app.put("/api/admin/rewards/:id", authenticate, requireAdmin, async (req, res) => {
    const input = validate(z.object({ name: z.string().min(1).optional(), description: z.string().min(1).optional(), pointsCost: z.number().int().positive().optional(), active: z.boolean().optional() }).refine((data) => Object.keys(data).length > 0), req.body);
    const reward = await loadRecord("rewards", rewards, routeId(req));
    if (!reward)
        return res.status(404).json({ error: "Reward not found" });
    Object.assign(reward, input);
    await saveRecord("rewards", rewards, reward.id, reward);
    await recordAudit(req.auth.userId, "reward.updated", "reward", reward.id, input);
    return res.json(reward);
});
app.delete("/api/admin/rewards/:id", authenticate, requireAdmin, async (req, res) => {
    const reward = await loadRecord("rewards", rewards, routeId(req));
    if (!reward)
        return res.status(404).json({ error: "Reward not found" });
    await deleteRecord("rewards", rewards, reward.id);
    await recordAudit(req.auth.userId, "reward.deleted", "reward", reward.id);
    return res.status(204).end();
});
app.get("/api/admin/rewards/rules", authenticate, requireAdmin, async (_req, res) => res.json(await loadCollection("rewardRules", rewardRules, true)));
app.post("/api/admin/rewards/rules", authenticate, requireAdmin, async (req, res) => {
    const input = validate(z.object({ id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/), label: z.string().min(1), points: z.number().int().nonnegative() }), req.body);
    if (await loadRecord("rewardRules", rewardRules, input.id))
        return res.status(409).json({ error: "Reward rule already exists" });
    await saveRecord("rewardRules", rewardRules, input.id, input);
    await recordAudit(req.auth.userId, "reward-rule.created", "reward-rule", input.id, { points: input.points });
    return res.status(201).json(input);
});
app.put("/api/admin/rewards/rules/:id", authenticate, requireAdmin, async (req, res) => {
    const input = validate(z.object({ label: z.string().min(1).optional(), points: z.number().int().nonnegative().optional() }).refine((data) => Object.keys(data).length > 0), req.body);
    const rule = await loadRecord("rewardRules", rewardRules, routeId(req));
    if (!rule)
        return res.status(404).json({ error: "Reward rule not found" });
    Object.assign(rule, input);
    await saveRecord("rewardRules", rewardRules, rule.id, rule);
    await recordAudit(req.auth.userId, "reward-rule.updated", "reward-rule", rule.id, input);
    return res.json(rule);
});
app.delete("/api/admin/rewards/rules/:id", authenticate, requireAdmin, async (req, res) => {
    const rule = await loadRecord("rewardRules", rewardRules, routeId(req));
    if (!rule)
        return res.status(404).json({ error: "Reward rule not found" });
    await deleteRecord("rewardRules", rewardRules, rule.id);
    await recordAudit(req.auth.userId, "reward-rule.deleted", "reward-rule", rule.id);
    return res.status(204).end();
});
app.use((_req, res) => res.status(404).json({ error: "Route not found" }));
const errorHandler = (error, _req, res, _next) => {
    if (error instanceof ZodError)
        return res.status(400).json({ error: "Validation failed", details: error.issues });
    const message = error instanceof Error ? error.message : "Internal server error";
    console.error("PetroVision API request failed:", error);
    const status = message.startsWith("No route found") ? 422 : 500;
    return res.status(status).json({ error: status === 500 ? "Internal server error" : message });
};
app.use(errorHandler);
export { app };
export default app;
