🩸 LifeLink — Smart Blood Donation & Coordination Platform (Final Evaluation)

Bridging volunteer blood donors and verified hospitals through ABO/Rh biological compatibility matching, progressive emergency escalation, donor availability scheduling, blood bank inventory management, and end-to-end donation tracking.

📖 Project Overview

LifeLink is a full-stack blood donation and hospital coordination platform built on Node.js, Express.js, MongoDB/Mongoose, Vanilla JavaScript, and React + Vite.

It preserves the core LifeLink public portal and role workspaces at / (index.html, CSS/, JS/) while extending the platform with a modular React + Vite Operations Hub mounted at /app (client/) backed by the unified Express REST API and MongoDB database.

Key Modules
Core Platform & Portal (/)
Public landing experience, compatible blood-group overview, and registered donor discovery with privacy-masked phone numbers.
3-step Donor Registration Wizard, role-based authentication (donor, hospital, admin), hospital license verification, and admin audit console.
React Operations Hub (/app)
Request Broadcast (/app/broadcast): Verified hospitals create and manage emergency/urgent blood requests with component, unit count, and deadline controls.
Live Donor Matcher (/app/matcher): Safety-first ABO/Rh donor matching with 90-day recovery cooldown filters, zone scoring, and explainable match reasons.
Smart Emergency Escalation (/app/escalation): Progressive hospital search radius expansion (5 km → 10 km → 25 km) with deduplicated donor outreach and stage history.
Donor Availability Calendar (/app/calendar): Monthly calendar where donors mark specific dates as available or unavailable independently of medical eligibility/cooldowns.
Blood Bank Inventory (/app/inventory): Hospital/blood-bank stock tracking by blood group, low/critical threshold alerts, negative-stock prevention, and transaction ledger (incoming / issue).
Donor Inbox (/app/inbox) & Donation Tracking (/app/tracking): Donor invitation acceptance/decline workflow and timestamped 7-stage donation lifecycle tracking (Request Created through Request Fulfilled).
⚕️ Clinical & Safety Posture

IMPORTANT

LifeLink is a logistical coordination and donor discovery platform. Algorithmic matches, cooldown checks, and inventory dashboards support coordination only and do not replace laboratory crossmatching, infectious disease screening, or clinical suitability clearance performed by qualified blood-bank and hospital personnel.

🛠️ Technology Stack
Layer	Technologies
Portal UI (/)	HTML5, CSS3 (modular components), Vanilla ES6+ JavaScript
Evaluation 2 Modules (/app)	React 18, Vite 6, React Router DOM 6, Axios
Backend API	Node.js, Express.js (server/src/)
Database & ODM	MongoDB, Mongoose 8
Authentication & Security	JWT (jsonwebtoken), bcryptjs, helmet, cors, Express rate limiting, JWT revocation (RevokedToken)
Deployment	Render (render.yaml) + MongoDB Atlas / Local MongoDB
🏗️ System Architecture
📁 Project Structure (FINAL_EVALUATION/)
text
FINAL_EVALUATION/
├── client/                         # React + Vite Operations Hub (mounted at /app)
│   ├── src/
│   │   ├── api/http.js             # Axios instance with JWT interceptor
│   │   ├── components/             # Layout, LoginCard, ProtectedRoute, ConfirmDialog
│   │   ├── context/AuthContext.jsx # Unified session state using JWT + /api/auth/me
│   │   ├── pages/
│   │   │   ├── OverviewPage.jsx
│   │   │   ├── RequestBroadcastPage.jsx
│   │   │   ├── LiveMatcherPage.jsx
│   │   │   ├── EmergencyEscalationPage.jsx
│   │   │   ├── DonorCalendarPage.jsx
│   │   │   ├── BloodInventoryPage.jsx
│   │   │   ├── DonorInboxPage.jsx
│   │   │   └── DonationTrackingPage.jsx
│   │   ├── styles/lifelink-react.css
│   │   ├── App.jsx                 # React Router (<BrowserRouter basename="/app">)
│   │   └── main.jsx
│   ├── package.json
│   └── vite.config.js              # Base "/app/" & dev proxy to http://localhost:5000
├── CSS/                            # Modular stylesheets for the classic portal
├── JS/                             # Vanilla JS portal modules & API client
├── server/
│   ├── src/
│   │   ├── config/db.js            # MongoDB connection setup
│   │   ├── controllers/            # auth, availability, donor, escalation, health, hospital,
│   │   │                           # inventory, invitation, matcher, notification, request, tracking
│   │   ├── middleware/             # auth.js, rateLimiter.js, errorHandler.js, notFound.js
│   │   ├── models/                 # 13 Mongoose schemas
│   │   ├── routes/                 # 12 modular route files aggregated in routes/index.js
│   │   ├── services/               # matcher.service.js & escalation.service.js
│   │   ├── utils/                  # logger.js, seedDemoData.js, backupDatabase.js, restoreDatabase.js
│   │   ├── app.js                  # Express app, static hosting (/ & /app), /api mount
│   │   └── server.js               # Server startup & graceful shutdown
│   └── tests/                      # auth.test.js, donor.test.js, invitations.test.js, matcher.test.js
├── index.html                      # Classic portal entry shell
├── package.json                    # Root server & client scripts
├── render.yaml                     # Render Web Service deployment configuration
└── .env.example                    # Environment variable template
🔌 REST API Endpoints (/api)

All API routes are mounted under /api via server/src/routes/index.js:

Module	Base Path	Key Endpoints	Access / Role
Health	/api/health	GET /	Public
Auth	/api/auth	POST /register, POST /login, POST /forgot-password, POST /reset-password, GET /me, PATCH /me/profile, POST /logout, GET /users, PATCH /users/:id/status	Public / Authenticated / Admin
Donors	/api/donors	GET /, GET /:id, GET /:id/contact, POST /register-wizard, PATCH /:id/availability, POST /:id/donations, DELETE /:id	Public (masked) / Owner / Admin
Requests	/api/requests	GET /, GET /:id, POST /, PATCH /:id, POST /:id/cancel, POST /:id/fulfill, DELETE /:id	Public read / Verified Hospital / Admin delete
Hospital	/api/hospital	GET /dashboard-stats, GET /list, GET /profile/:id, PATCH /:id/verify, GET /audit-logs	Optional Auth / Staff / Admin
Matcher	/api/matcher	POST /find-matches, GET /request/:requestId	Verified Hospital / Admin
Invitations	/api/invitations	POST /send, GET /request/:requestId, GET /inbox, PATCH /:id/respond	Verified Hospital / Donor / Admin
Notifications	/api/notifications	GET /, PATCH /:id/read, PATCH /mark-all-read, POST /check-escalation	Authenticated / Hospital / Admin
Escalation	/api/escalation	GET /active, GET /:requestId, POST /:requestId/run	Verified Hospital / Admin
Availability	/api/availability	GET /me, PUT /date, PUT /bulk, GET /donor/:donorId	Donor / Verified Hospital / Admin
Inventory	/api/inventory	GET /, POST /incoming, POST /issue, PATCH /thresholds, GET /transactions	Verified Hospital / Admin
Tracking	/api/tracking	GET /requests, GET /requests/:requestId, PATCH /invitations/:id/stage, GET /donor/history	Authenticated / Verified Hospital / Donor
⚙️ Local Setup & Running the Project
1. Prerequisites
Node.js (v18+ recommended) & npm
MongoDB running locally (mongodb://127.0.0.1:27017/lifelink) or a MongoDB Atlas connection string
2. Configure Environment Variables

Copy .env.example to .env inside FINAL_EVALUATION/ and set your values:

env
PORT=5000
NODE_ENV=development
MONGODB_URI=mongodb://127.0.0.1:27017/lifelink
JWT_SECRET=replace_with_a_strong_random_secret
JWT_EXPIRES_IN=7d
CLIENT_ORIGIN=http://127.0.0.1:5500,http://localhost:5500,http://localhost:5000
DISABLE_RATE_LIMIT=false

Security Note: Never commit .env, database backups, or node_modules/ to GitHub.

3. Install Dependencies & Build React Operations Hub
bash
cd FINAL_EVALUATION
npm install
npm run client:install
npm run client:build
4. Seed Demonstration Data (Optional)
bash
npm run seed

After seeding, the following synthetic accounts are available for testing:

Role	Email	Password
Authorized Hospital	hospital@citycare.org	HospitalSecurePass123!
Hospital MO (Jane Doe)	jane.doe@citycare.org	JaneDoeSecure123!
Unverified Hospital	clinic@metrocare.org	ClinicSecurePass123!
Admin	admin@lifelink.internal	AdminSecurePass123!
Donor (Universal O-)	aarav.donor@example.com	DonorSecurePass123!
Donor (Active A+)	priya.donor@example.com	DonorSecurePass123!
5. Start the Application
bash
# Start unified backend + built frontends
npm start
Classic Portal: http://localhost:5000/
React Operations Hub: http://localhost:5000/app
API Health Check: http://localhost:5000/api/health

For active React frontend development with Vite HMR alongside the Express backend:

bash
# Terminal 1: Start Express API
npm run dev
# Terminal 2: Start Vite dev server (proxies /api to http://localhost:5000)
npm run client:dev
🧪 Testing Scripts

With the backend server and MongoDB running (npm start), run the available integration test scripts inside server/tests/:

bash
npm run test:auth         # node server/tests/auth.test.js
npm run test:donor        # node server/tests/donor.test.js
npm run test:matcher      # node server/tests/matcher.test.js
npm run test:invitations  # node server/tests/invitations.test.js

Note: Check package.json and server/tests/ before running npm test — package.json also references additional test script entries if added to server/tests/.

☁️ Deployment (Render)

render.yaml defines the production Web Service configuration:

Build Command: npm install (include npm run client:install && npm run client:build if building client/dist during Render deployment)
Start Command: node server/src/server.js
Required Production Env Vars: NODE_ENV=production, MONGODB_URI, JWT_SECRET, JWT_EXPIRES_IN=7d, RATE_LIMIT_MAX=100, RATE_LIMIT_WINDOW_MS=900000
