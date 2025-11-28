# WebSocket Application

A production-ready WebSocket application built with Node.js, TypeScript, Socket.IO, and Redis. Features JWT authentication, Admin API for message distribution, and support for Docker and Kubernetes deployments.

## Features

- 🔐 **JWT Authentication** - Secure token-based authentication
- 📡 **Real-time WebSocket Communication** - Using Socket.IO with Redis adapter for scaling
- 🏢 **Admin API** - REST API for broadcasting messages to users and channels
- 🔌 **Channel Management** - Public and private channels support
- 🚀 **Microservice Ready** - External applications can send messages via Admin API
- 🐳 **Docker Support** - Development and production Docker configurations
- ☸️ **Kubernetes Ready** - Complete K8s manifests for deployment
- 🔒 **Security** - Rate limiting, CORS, Helmet, input validation
- 📊 **Monitoring** - Health checks, logging, and stats endpoints
- ✅ **Testing** - Unit tests with Jest

## Quick Start

### Prerequisites

- Node.js 18+
- Redis (or use Docker)
- npm or yarn

### Local Development

1. **Clone and install dependencies:**
   ```bash
   npm install
   ```

2. **Create environment file:**
   ```bash
   cp .env.example .env
   # Edit .env with your configuration
   ```

3. **Start Redis (if not using Docker):**
   ```bash
   redis-server
   ```

4. **Start the development server:**
   ```bash
   npm run dev
   ```

5. **Open the test client:**
   Navigate to http://localhost:3000

### Using Docker (Recommended)

**Development mode (with hot reload):**
```bash
docker-compose -f docker-compose.dev.yml up --build
```

**Production mode:**
```bash
docker-compose up --build
```

## API Documentation

### Authentication API

#### Login
```http
POST /api/auth/login
Content-Type: application/json

{
  "username": "user1",
  "password": "user123"
}
```

#### Register
```http
POST /api/auth/register
Content-Type: application/json

{
  "username": "newuser",
  "password": "password123"
}
```

#### Refresh Token
```http
POST /api/auth/refresh
Content-Type: application/json

{
  "refreshToken": "your-refresh-token"
}
```

### Admin API (Requires X-API-Key header)

#### Broadcast to All Users
```http
POST /api/admin/broadcast
X-API-Key: your-admin-api-key
Content-Type: application/json

{
  "type": "broadcast",
  "event": "notification",
  "data": { "message": "Hello everyone!" }
}
```

#### Broadcast to Channel
```http
POST /api/admin/broadcast
X-API-Key: your-admin-api-key
Content-Type: application/json

{
  "type": "channel",
  "target": "general",
  "event": "announcement",
  "data": { "message": "Channel announcement" }
}
```

#### Send to Specific User
```http
POST /api/admin/broadcast
X-API-Key: your-admin-api-key
Content-Type: application/json

{
  "type": "user",
  "target": "user-id",
  "event": "private-message",
  "data": { "message": "Hello user!" }
}
```

#### Get Server Stats
```http
GET /api/admin/stats
X-API-Key: your-admin-api-key
```

#### Get Online Users
```http
GET /api/admin/users
X-API-Key: your-admin-api-key
```

#### Get Channels
```http
GET /api/admin/channels
X-API-Key: your-admin-api-key
```

### Health Endpoints

```http
GET /api/health       # General health check
GET /api/health/ready # Readiness probe (for K8s)
GET /api/health/live  # Liveness probe (for K8s)
```

## WebSocket Events

### Client to Server

| Event | Payload | Description |
|-------|---------|-------------|
| `join:channel` | `{ channel: string, isPrivate?: boolean }` | Join a channel |
| `leave:channel` | `{ channel: string }` | Leave a channel |
| `message` | `{ channel?: string, toUser?: string, event: string, data: any }` | Send message |
| `get:online:users` | - | Get online users list |
| `get:channels` | - | Get available channels |
| `ping` | - | Connection health check |

### Server to Client

| Event | Description |
|-------|-------------|
| `connected` | Connection established with user info |
| `message` | Incoming message |
| `channel:user:joined` | User joined a channel |
| `channel:user:left` | User left a channel |
| `channel:user:offline` | User went offline |

## Microservice Integration

External applications can integrate with this WebSocket server using the Admin API:

```javascript
// Example: Node.js microservice sending notification
const axios = require('axios');

async function notifyUser(userId, message) {
  await axios.post('http://websocket-service/api/admin/broadcast', {
    type: 'user',
    target: userId,
    event: 'notification',
    data: { message }
  }, {
    headers: {
      'X-API-Key': process.env.WEBSOCKET_ADMIN_API_KEY
    }
  });
}

async function notifyChannel(channel, message) {
  await axios.post('http://websocket-service/api/admin/broadcast', {
    type: 'channel',
    target: channel,
    event: 'update',
    data: { message }
  }, {
    headers: {
      'X-API-Key': process.env.WEBSOCKET_ADMIN_API_KEY
    }
  });
}
```

## Kubernetes Deployment

1. **Apply the manifests:**
   ```bash
   kubectl apply -f k8s/namespace.yaml
   kubectl apply -f k8s/secrets.yaml
   kubectl apply -f k8s/configmap.yaml
   kubectl apply -f k8s/redis.yaml
   kubectl apply -f k8s/deployment.yaml
   kubectl apply -f k8s/ingress.yaml
   ```

2. **Update secrets for production:**
   ```bash
   kubectl create secret generic websocket-app-secrets \
     --from-literal=JWT_SECRET='your-production-secret' \
     --from-literal=ADMIN_API_KEY='your-production-api-key' \
     --from-literal=REDIS_PASSWORD='your-redis-password' \
     -n websocket-app
   ```

## Configuration

| Variable | Description | Default |
|----------|-------------|---------|
| `NODE_ENV` | Environment | `development` |
| `PORT` | Server port | `3000` |
| `HOST` | Server host | `0.0.0.0` |
| `JWT_SECRET` | JWT signing secret | Required |
| `JWT_EXPIRES_IN` | Token expiration | `1h` |
| `JWT_REFRESH_EXPIRES_IN` | Refresh token expiration | `7d` |
| `REDIS_HOST` | Redis host | `localhost` |
| `REDIS_PORT` | Redis port | `6379` |
| `REDIS_PASSWORD` | Redis password | Empty |
| `REDIS_DB` | Redis database | `0` |
| `ADMIN_API_KEY` | Admin API authentication key | Required |
| `CORS_ORIGINS` | Allowed CORS origins | `http://localhost:3000` |
| `RATE_LIMIT_WINDOW_MS` | Rate limit window | `60000` |
| `RATE_LIMIT_MAX_REQUESTS` | Max requests per window | `100` |
| `LOG_LEVEL` | Logging level | `info` |

## Scripts

```bash
npm run dev          # Start development server with hot reload
npm run build        # Build TypeScript
npm start            # Start production server
npm test             # Run all tests
npm run test:unit    # Run unit tests
npm run lint         # Run ESLint
npm run lint:fix     # Fix ESLint errors
npm run format       # Format code with Prettier
```

## Security Considerations

- Always use HTTPS in production
- Change default JWT_SECRET and ADMIN_API_KEY
- Configure CORS_ORIGINS appropriately
- Enable Redis authentication in production
- Review rate limiting settings
- Use Kubernetes Network Policies for additional security

## Demo Users

For testing purposes, the following users are pre-configured:

| Username | Password | Role |
|----------|----------|------|
| admin | admin123 | admin |
| user1 | user123 | user |
| user2 | user123 | user |

## License

MIT
