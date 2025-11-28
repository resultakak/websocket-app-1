# WebSocket Gateway Service

A production-grade WebSocket gateway service with an admin HTTP API, designed for microservices architectures.

## Features

- 🔐 **JWT Authentication** - Secure WebSocket connections and admin API with JWT tokens
- 📢 **Channel/Room Management** - Support for public channels and private user channels
- 🔄 **Redis Pub/Sub** - Horizontal scaling with Redis for cross-instance message delivery
- 🌐 **Admin HTTP API** - RESTful API for broadcasting messages to users and channels
- 🐳 **Docker Ready** - Dockerfile and docker-compose for easy deployment
- ☸️ **Kubernetes Ready** - Example manifests for Kubernetes deployment
- 🧪 **Tested** - Unit and integration tests with Jest
- 📝 **TypeScript** - Fully typed with strict TypeScript configuration

## Tech Stack

- **Runtime**: Node.js + TypeScript
- **HTTP Server**: Express.js
- **WebSocket**: ws library
- **Redis Client**: ioredis
- **Validation**: Zod
- **Logging**: Pino
- **Testing**: Jest + Supertest

### Architecture Decision

We chose Express + ws over NestJS for simplicity and smaller bundle size. The ws library provides:
- Low-level control over WebSocket connections
- Support for per-connection metadata
- Built-in ping/pong for connection health
- Efficient memory usage

## Project Structure

```
├── src/
│   ├── main.ts                 # Application bootstrap
│   ├── config/                 # Configuration module
│   ├── domain/
│   │   ├── entities/           # Domain entities (Connection, Channel)
│   │   ├── services/           # Domain services (JWT, ConnectionManager)
│   │   └── value-objects/      # Value objects (Message types)
│   ├── infrastructure/
│   │   ├── http/
│   │   │   ├── controllers/    # HTTP route handlers
│   │   │   └── middlewares/    # Auth, validation, error handling
│   │   ├── ws/                 # WebSocket gateway
│   │   ├── redis/              # Redis pub/sub manager
│   │   └── logging/            # Pino logger setup
│   └── tests/
│       ├── unit/               # Unit tests
│       └── integration/        # Integration tests
├── frontend/                   # Test client (HTML/JS)
├── k8s/                        # Kubernetes manifests
├── Dockerfile
├── docker-compose.yml
└── README.md
```

## Quick Start

### Prerequisites

- Node.js 18+
- Redis (for pub/sub)
- npm or yarn

### Local Development

1. **Clone and install dependencies**
   ```bash
   npm install
   ```

2. **Set up environment**
   ```bash
   cp .env.example .env
   # Edit .env with your configuration
   ```

3. **Start Redis** (using Docker)
   ```bash
   docker run -d -p 6379:6379 redis:7-alpine
   ```

4. **Start the server**
   ```bash
   npm run dev
   ```

5. **Open the test client**
   Open `frontend/index.html` in your browser

### Using Docker Compose

```bash
# Start all services (gateway, Redis, frontend)
docker-compose up -d

# View logs
docker-compose logs -f websocket-gateway

# Stop services
docker-compose down
```

Access:
- WebSocket Gateway: http://localhost:3000
- Frontend Test Client: http://localhost:8080
- Redis: localhost:6379

## API Reference

### Health Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/health` | GET | Basic health check |
| `/ready` | GET | Readiness check (includes Redis status) |

### Authentication Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/auth/token` | POST | Generate JWT token (for testing) |

**Request Body:**
```json
{
  "userId": "user-123",
  "roles": ["ROLE_USER"],
  "email": "user@example.com"
}
```

### Admin API Endpoints

All admin endpoints require JWT authentication with `ROLE_ADMIN` or `ROLE_SERVICE`.

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/admin/broadcast` | POST | Broadcast to all or specific channel |
| `/admin/send-to-user` | POST | Send to specific user |
| `/admin/send-to-channel` | POST | Send to specific channel |
| `/admin/channels` | POST | Create/configure channel |
| `/admin/stats` | GET | Get connection statistics |

**Broadcast Example:**
```bash
curl -X POST http://localhost:3000/admin/broadcast \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <admin-token>" \
  -d '{"data": {"message": "Hello everyone!"}}'
```

**Send to User Example:**
```bash
curl -X POST http://localhost:3000/admin/send-to-user \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <admin-token>" \
  -d '{"userId": "user-123", "data": {"message": "Hello user!"}}'
```

### WebSocket API

Connect to: `ws://localhost:3000/ws?token=<jwt-token>`

**Client → Server Messages:**

```typescript
// Join channel
{ "type": "join_channel", "channel": "general" }

// Leave channel
{ "type": "leave_channel", "channel": "general" }

// Send message to channel
{ "type": "send_message", "channel": "general", "content": { "text": "Hello!" } }

// Ping
{ "type": "ping" }
```

**Server → Client Messages:**

```typescript
// Connected
{ "type": "connected", "data": { "connectionId": "...", "userId": "...", "channels": [...] } }

// Channel joined
{ "type": "channel_joined", "channel": "general" }

// Channel left
{ "type": "channel_left", "channel": "general" }

// Message received
{ "type": "message", "channel": "general", "data": { ... } }

// Error
{ "type": "error", "error": "Error message" }

// Pong
{ "type": "pong" }
```

## Configuration

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | 3000 | HTTP server port |
| `WS_PATH` | /ws | WebSocket endpoint path |
| `NODE_ENV` | development | Environment (development/production/test) |
| `REDIS_URL` | redis://localhost:6379 | Redis connection URL |
| `JWT_SECRET` | - | JWT secret for HS256 |
| `JWT_PUBLIC_KEY` | - | JWT public key for RS256 |
| `JWT_ALGORITHM` | HS256 | JWT algorithm (HS256/RS256) |
| `JWT_EXPIRATION` | 1h | JWT token expiration |
| `RATE_LIMIT_WINDOW_MS` | 60000 | Rate limit window (ms) |
| `RATE_LIMIT_MAX_REQUESTS` | 100 | Max requests per window |
| `CORS_ORIGIN` | * | CORS allowed origins |
| `LOG_LEVEL` | info | Log level |

## Testing

```bash
# Run all tests
npm test

# Run with coverage
npm run test:coverage

# Run in watch mode
npm run test:watch
```

## Building

```bash
# Build TypeScript
npm run build

# Start production server
npm start
```

## Kubernetes Deployment

Example manifests are provided in `k8s/deployment.yaml`.

**Key considerations:**

1. **Sticky Sessions**: For WebSocket connections, consider using session affinity or upstream hashing
2. **Ingress**: Configure your ingress controller for WebSocket upgrade support
3. **Secrets**: Store JWT_SECRET and REDIS_URL in Kubernetes secrets
4. **Scaling**: Multiple replicas work together via Redis pub/sub

**Deploy:**
```bash
kubectl apply -f k8s/deployment.yaml
```

**Important Ingress Annotations (NGINX):**
```yaml
nginx.ingress.kubernetes.io/proxy-read-timeout: "3600"
nginx.ingress.kubernetes.io/proxy-send-timeout: "3600"
```

## Security

- All WebSocket connections require valid JWT tokens
- Admin API requires `ROLE_ADMIN` or `ROLE_SERVICE` role
- Rate limiting on admin endpoints
- Input validation with Zod
- Helmet.js for HTTP security headers
- CORS configuration

## Monitoring

The service exposes:
- `/health` - Kubernetes liveness probe
- `/ready` - Kubernetes readiness probe
- `/admin/stats` - Connection and channel statistics

Structured JSON logs are output via Pino for easy integration with log aggregators.

## License

ISC