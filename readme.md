# 🩸 LifeLink – Smart Blood Donation & Coordination Platform

A full-stack blood donation and healthcare coordination platform that connects donors, hospitals and blood banks through donor matching, blood request management, inventory coordination and donation tracking.

## 1. Project Overview

LifeLink aims to simplify blood donation coordination by providing a centralized platform where:

- Donors can register, manage profiles and update availability.
- Hospitals can create blood requests and discover compatible donors.
- A smart matching engine helps identify potential donors.
- Hospitals can manage blood inventory and monitor stock.
- Emergency escalation workflows help coordinate urgent requests.
- Notifications and donation tracking improve coordination.

## 2. Technology Stack

| Component | Technology |
|---|---|
| Frontend | HTML5, CSS3, JavaScript |
| Modern Frontend | React.js, Vite |
| Backend | Node.js, Express.js |
| Database | MongoDB |
| ODM | Mongoose |
| Authentication | JWT |
| Password Hashing | bcryptjs |
| API Client | Axios |
| Security | Helmet, CORS, Rate Limiting |
| Deployment | Render |
| Database Hosting | MongoDB Atlas |

## 3. Project Architecture

```text
LifeLink
│
├── Frontend
│   ├── HTML
│   ├── CSS
│   ├── JavaScript
│   └── React + Vite
│
├── Backend
│   ├── Express Server
│   ├── REST API
│   ├── Authentication Middleware
│   ├── Controllers
│   ├── Routes
│   └── Services
│
└── Database
    ├── Users
    ├── Donor Profiles
    ├── Blood Requests
    ├── Hospitals
    ├── Inventory
    ├── Invitations
    ├── Notifications
    └── Donation Records
```

## 4. Core Features

### Smart Donor Matching
- Blood group compatibility.
- Donor availability checking.
- Location-based matching.
- Match scoring and matching reasons.
- Donor eligibility and cooldown checks.

### Donor Management
- Donor registration.
- Profile management.
- Availability calendar.
- Donation history.
- Invitation inbox.

### Hospital Management
- Hospital dashboard.
- Hospital profile management.
- Blood request creation.
- Donor invitation management.
- Hospital verification.
- Audit logs.

### Blood Inventory Management
- Incoming blood stock.
- Outgoing stock issuance.
- Inventory threshold management.
- Inventory transaction history.

### Emergency Escalation
- Active escalation requests.
- Escalation status monitoring.
- Escalation execution.
- Deadline-related notification workflows.

### Notification Management
- User notifications.
- Individual notification status.
- Mark all notifications as read.
- Deadline and escalation checks.

### Donation Tracking
- Request tracking.
- Donation stage updates.
- Donor donation history.

---

# 5. REST API Documentation

**Base URL (Local):**

```text
http://localhost:5000/api
```

**Production Base URL:**

```text
https://YOUR-RENDER-DOMAIN.onrender.com/api
```

All endpoints below are taken from the Express route definitions in the project.

### 5.1 Health Check API

| Method | Endpoint | Access | Description |
|---|---|---|---|
| GET | `/health` | Public | Check backend health |

### 5.2 Authentication APIs

Base path: `/auth`

| Method | Endpoint | Access | Description |
|---|---|---|---|
| POST | `/register` | Public | Register a user |
| POST | `/login` | Public | Authenticate user |
| POST | `/forgot-password` | Public | Initiate password recovery |
| POST | `/reset-password` | Public | Reset password |
| GET | `/me` | Authenticated | Get current user |
| PATCH | `/me/profile` | Authenticated | Update user profile |
| POST | `/logout` | Authenticated | Logout user |
| GET | `/users` | Admin | List users |
| PATCH | `/users/:id/status` | Admin | Update user status |

### 5.3 Donor APIs

Base path: `/donors`

| Method | Endpoint | Access | Description |
|---|---|---|---|
| GET | `/` | Public / Optional Auth | Get all donors |
| GET | `/:id` | Public / Optional Auth | Get donor details |
| GET | `/:id/contact` | Authenticated | Get donor contact information |
| POST | `/register-wizard` | Public / Optional Auth | Register donor through wizard |
| PATCH | `/:id/availability` | Authenticated | Update donor availability |
| POST | `/:id/donations` | Authenticated | Add donation record |
| DELETE | `/:id` | Authenticated | Delete donor |

### 5.4 Blood Request APIs

Base path: `/requests`

| Method | Endpoint | Access | Description |
|---|---|---|---|
| GET | `/` | Public / Optional Auth | Get all blood requests |
| GET | `/:id` | Public / Optional Auth | Get request details |
| POST | `/` | Verified Hospital / Admin | Create blood request |
| PATCH | `/:id` | Verified Hospital / Admin | Update blood request |
| POST | `/:id/cancel` | Verified Hospital / Admin | Cancel blood request |
| POST | `/:id/fulfill` | Verified Hospital / Admin | Mark request fulfilled |
| DELETE | `/:id` | Admin | Delete blood request |

### 5.5 Smart Matching APIs

Base path: `/matcher`

| Method | Endpoint | Access | Description |
|---|---|---|---|
| POST | `/find-matches` | Verified Hospital / Admin | Find compatible donors |
| GET | `/request/:requestId` | Verified Hospital / Admin | Find matches for existing request |

### 5.6 Hospital APIs

Base path: `/hospital`

| Method | Endpoint | Access | Description |
|---|---|---|---|
| GET | `/dashboard-stats` | Public / Optional Auth | Get hospital dashboard statistics |
| GET | `/list` | Admin | List registered hospitals |
| GET | `/profile/:id` | Public / Optional Auth | Get hospital profile |
| PATCH | `/:id/verify` | Admin | Verify hospital |
| GET | `/audit-logs` | Hospital / Admin | Get audit logs |

### 5.7 Invitation APIs

Base path: `/invitations`

| Method | Endpoint | Access | Description |
|---|---|---|---|
| POST | `/send` | Verified Hospital / Admin | Send donor invitation |
| GET | `/request/:requestId` | Hospital / Admin | Get invitations for request |
| GET | `/inbox` | Donor / Admin | Get donor invitation inbox |
| PATCH | `/:id/respond` | Donor / Admin | Respond to invitation |

### 5.8 Donor Availability APIs

Base path: `/availability`

| Method | Endpoint | Access | Description |
|---|---|---|---|
| GET | `/me` | Donor / Admin | Get personal availability calendar |
| PUT | `/date` | Donor / Admin | Update availability for a date |
| PUT | `/bulk` | Donor / Admin | Update multiple availability dates |
| GET | `/donor/:donorId` | Authenticated | Get donor availability |

### 5.9 Blood Inventory APIs

Base path: `/inventory`

All endpoints require authentication and Hospital/Admin role, along with verified hospital access.

| Method | Endpoint | Access | Description |
|---|---|---|---|
| GET | `/` | Hospital / Admin | Get blood inventory |
| POST | `/incoming` | Hospital / Admin | Add incoming stock |
| POST | `/issue` | Hospital / Admin | Issue outgoing stock |
| PATCH | `/thresholds` | Hospital / Admin | Update inventory thresholds |
| GET | `/transactions` | Hospital / Admin | Get inventory transaction history |

### 5.10 Notification APIs

Base path: `/notifications`

| Method | Endpoint | Access | Description |
|---|---|---|---|
| GET | `/` | Authenticated | Get user notifications |
| PATCH | `/:id/read` | Authenticated | Mark notification as read |
| PATCH | `/mark-all-read` | Authenticated | Mark all notifications as read |
| POST | `/check-escalation` | Hospital / Admin | Check deadlines and escalation conditions |

### 5.11 Emergency Escalation APIs

Base path: `/escalation`

All endpoints require authentication and Hospital/Admin role with verified hospital access.

| Method | Endpoint | Access | Description |
|---|---|---|---|
| GET | `/active` | Hospital / Admin | Get active escalation requests |
| GET | `/:requestId` | Hospital / Admin | Get escalation details |
| POST | `/:requestId/run` | Hospital / Admin | Trigger escalation |

### 5.12 Donation Tracking APIs

Base path: `/tracking`

| Method | Endpoint | Access | Description |
|---|---|---|---|
| GET | `/requests` | Authenticated | Get tracked requests |
| GET | `/requests/:requestId` | Authenticated | Get tracked request details |
| PATCH | `/invitations/:id/stage` | Hospital / Admin | Update donation stage |
| GET | `/donor/history` | Donor / Admin | Get donor donation history |

**Note:** Endpoint access requirements are based on the route middleware. Some controllers also apply ownership and data-validation checks. All endpoints use the `/api` prefix.

---

# 6. Authentication and Authorization

LifeLink uses JSON Web Tokens (JWT) for authenticated API requests.

For protected endpoints, include the access token in the request header:

```http
Authorization: Bearer YOUR_JWT_TOKEN
Content-Type: application/json
```

### User Roles

| Role | Responsibilities |
|---|---|
| Donor | Manage profile, availability and invitations |
| Hospital | Manage requests, donors, inventory and tracking |
| Admin | Manage users, hospital verification and administrative operations |

The backend uses authentication and authorization middleware to protect restricted resources.

---

# 7. Database Models

The project uses MongoDB with Mongoose.

| Model | Purpose |
|---|---|
| User | User authentication and account information |
| DonorProfile | Donor information |
| DonorAvailability | Donor availability calendar |
| BloodRequest | Blood requirement records |
| HospitalProfile | Hospital information |
| BloodInventory | Blood stock information |
| InventoryTransaction | Inventory transaction history |
| Invitation | Donor invitation records |
| Notification | User notifications |
| DonationRecord | Donation records |
| EscalationHistory | Emergency escalation history |
| AuditLog | Activity audit records |
| RevokedToken | Revoked authentication tokens |

---

# 8. Project Folder Structure

```text
LifeLink/
│
├── client/
│   ├── src/
│   │   ├── api/
│   │   ├── components/
│   │   ├── context/
│   │   ├── pages/
│   │   └── styles/
│   ├── index.html
│   ├── package.json
│   └── vite.config.js
│
├── CSS/
│   ├── components/
│   └── style.css
│
├── JS/
│   ├── admin.js
│   ├── auth.js
│   ├── chatbot.js
│   ├── donors.js
│   ├── matcher.js
│   ├── requests.js
│   └── other frontend modules
│
├── server/
│   ├── src/
│   │   ├── config/
│   │   ├── controllers/
│   │   ├── middleware/
│   │   ├── models/
│   │   ├── routes/
│   │   ├── services/
│   │   ├── utils/
│   │   ├── app.js
│   │   └── server.js
│   │
│   └── tests/
│
├── index.html
├── package.json
├── package-lock.json
├── render.yaml
└── .env.example
```

---

# 9. Installation and Setup

### Prerequisites

- Node.js 18 or later
- npm
- MongoDB or MongoDB Atlas
- Git

### Step 1: Clone Repository

```bash
git clone https://github.com/YOUR_USERNAME/LifeLink.git

cd LifeLink
```

### Step 2: Install Backend Dependencies

```bash
npm install
```

### Step 3: Install Frontend Dependencies

```bash
npm run client:install
```

### Step 4: Configure Environment Variables

Create a `.env` file in the project root.

```env
PORT=5000
NODE_ENV=development

MONGODB_URI=mongodb://127.0.0.1:27017/lifelink

JWT_SECRET=your_secure_secret_key
JWT_EXPIRES_IN=7d
```

Configure a secure JWT secret and your actual MongoDB connection string.

### Step 5: Run Backend

```bash
npm run dev
```

Backend runs at:

```text
http://localhost:5000
```

### Step 6: Run React Frontend

Open another terminal:

```bash
npm run client:dev
```

### Step 7: Build React Frontend

```bash
npm run client:build
```

The Express application serves the built React application under `/app` when the build directory exists.

---

# 10. Testing

Run the configured test suite:

```bash
npm test
```

Individual test commands:

```bash
npm run test:auth
npm run test:donor
npm run test:hospital
npm run test:matcher
npm run test:invitations
npm run test:notifications
npm run test:e2e
npm run test:bugs
npm run test:eval2
```

Test files are located inside:

```text
server/tests/
```

---

# 11. Deployment

LifeLink is configured for deployment using Render and MongoDB Atlas.

### Deployment Architecture

- Frontend: React/Vite and public HTML interface.
- Backend: Node.js and Express.
- Database: MongoDB Atlas.
- Hosting: Render.

### Render Build Command

For the combined frontend and backend deployment:

```bash
npm install && npm --prefix client install && npm --prefix client run build
```

### Start Command

```bash
node server/src/server.js
```

### Required Environment Variables

| Variable | Description |
|---|---|
| NODE_ENV | Application environment |
| PORT | Server port |
| MONGODB_URI | MongoDB connection string |
| JWT_SECRET | Secure JWT signing secret |
| JWT_EXPIRES_IN | JWT expiration duration |

The backend health endpoint is:

```text
/api/health
```

---

# 12. Team Contributions

LifeLink is developed collaboratively across three development areas:

| Contribution | Responsibilities |
|---|---|
| Frontend Development | UI, dashboards, navigation and responsive styling |
| Backend Core Development | Authentication, database models, donor management, requests and matching |
| Backend Operations Development | Hospital management, inventory, notifications, emergency escalation and donation tracking |

### Backend Operations Contribution

The operational backend modules include:

- Hospital management APIs.
- Blood inventory management APIs.
- Notification management APIs.
- Emergency escalation APIs.
- Donation tracking APIs.
- Backend integration and evaluation tests.

---

# 13. Future Enhancements

- Real-time donor and hospital communication.
- Improved geographical donor discovery.
- Advanced analytics for blood inventory.
- Enhanced notification delivery.
- Expanded hospital and blood-bank integrations.

---

# 14. Healthcare Disclaimer

LifeLink supports blood donation coordination and preliminary donor matching. Final donor eligibility, blood compatibility, screening and transfusion decisions must be verified by qualified healthcare professionals and authorized blood-bank personnel.

---

## Project Vision

**LifeLink – Connecting Donors. Coordinating Care. Saving Lives.** 🩸
