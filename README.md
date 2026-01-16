# Kilo Code Billing Infrastructure

## Description

Kilo Code billing infrastructure with Stripe integration and PostHog tracking. This project provides a comprehensive billing system with support for:

- Usage tracking per AI model and cloud feature
- Flexible billing models (per-model, cloud-consumption, trial extensions, promotional codes)
- Robust Stripe webhook handling with idempotency and retry logic
- Real-time usage aggregation and reporting
- Audit logging for compliance
- Stripe integration for payment processing
- PostHog integration for event tracking

## Technology Stack

- **Node.js** - Backend server environment
- **Express.js** - Web framework for building APIs
- **PostgreSQL** - Relational database
- **Prisma** - Database ORM
- **Stripe** - Payment processing API
- **PostHog** - Product analytics and event tracking
- **Winston** - Logging library
- **Docker** - Containerization
- **Jest** - Testing framework
- **Supertest** - HTTP assertions for testing

## Project Structure

```
├── src/
│   ├── api/
│   │   ├── controllers/        # API route handlers
│   │   └── routes/             # API endpoints
│   ├── services/               # Business logic services
│   │   ├── billing/            # Billing management
│   │   ├── stripe/             # Stripe integration
│   │   └── usage/              # Usage tracking and PostHog integration
│   ├── models/                 # Prisma schema and database models
│   ├── config/                 # Configuration files
│   └── index.js                # Express server entry point
├── tests/
│   └── unit/                   # Unit tests
├── prisma/                     # Prisma schema and migrations
├── logs/                       # Winston log files
├── Dockerfile                  # Docker container configuration
├── docker-compose.yml          # Docker Compose configuration
├── .env.example                # Environment variables template
├── package.json                # Dependencies and scripts
├── .gitignore                  # Files to be ignored by Git
└── README.md                   # Project documentation
```

## Installation

### Prerequisites

- Node.js (>= 16.0.0)
- npm or yarn
- Docker (for containerized setup)
- PostgreSQL server (or use Docker container)

### Local Installation

1. Clone the repository:
   ```bash
   git clone <repository_url>
   cd kilo-code-billing-infrastructure
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Set up environment variables:
   ```bash
   cp .env.example .env
   # Edit .env file to add your credentials
   ```

4. Configure Prisma:
   ```bash
   npx prisma generate
   npx prisma migrate dev --name initial
   ```

5. Start the server:
   ```bash
   npm run dev
   ```

### Docker Installation

1. Build and run with Docker Compose:
   ```bash
   docker-compose up -d
   ```

2. Run migrations:
   ```bash
   docker exec -it kilo-billing-app npm run db:migrate
   ```

3. Access the application at: `http://localhost:3000`

## API Endpoints

### Health Check
- `GET /health` - Health check endpoint

### API v1
- `GET /api/v1/test` - Test endpoint

### Usage Tracking
- `POST /api/v1/usage` - Create usage event
- `GET /api/v1/usage/users/:userId` - Get user's usage events
- `GET /api/v1/usage/users/:userId/aggregation` - Get usage aggregation by user and period
- `GET /api/v1/usage/models/:modelId` - Get model usage statistics
- `GET /api/v1/usage/features/:featureType` - Get cloud feature usage statistics
- `GET /api/v1/usage/trend` - Get usage trend data

### Billing
- `POST /api/v1/billing/checkout` - Create checkout session for subscription
- `POST /api/v1/billing/invoices` - Create invoice
- `POST /api/v1/billing/promo-codes` - Apply promotional code
- `POST /api/v1/billing/trial-extensions` - Extend trial period
- `GET /api/v1/billing/users/:userId/history` - Get billing history
- `POST /api/v1/billing/invoices/:invoiceId/mark-paid` - Mark invoice as paid
- `GET /api/v1/billing/pricing` - Get pricing information
- `GET /api/v1/billing/users/:userId/subscription` - Get subscription details
- `PUT /api/v1/billing/users/:userId/payment-method` - Update payment method
- `DELETE /api/v1/billing/users/:userId/subscription` - Cancel subscription

### Reporting
- `GET /api/v1/reporting/usage/users/:userId` - Get user usage report
- `GET /api/v1/reporting/usage/models/:modelId` - Get model usage report
- `GET /api/v1/reporting/usage/features/:featureType` - Get feature usage report
- `GET /api/v1/reporting/usage/system` - Get system usage report
- `GET /api/v1/reporting/revenue` - Get revenue report
- `GET /api/v1/reporting/all` - Get all reports

### Webhooks
- `POST /api/v1/webhooks/stripe` - Stripe webhook endpoint

### Users
- `POST /api/v1/users` - Create user
- `GET /api/v1/users/:userId` - Get user by ID
- `GET /api/v1/users` - Get all users
- `PUT /api/v1/users/:userId` - Update user
- `DELETE /api/v1/users/:userId` - Delete user

### Subscriptions
- `POST /api/v1/subscriptions` - Create subscription
- `GET /api/v1/subscriptions/:subscriptionId` - Get subscription by ID
- `GET /api/v1/subscriptions/users/:userId` - Get user's subscriptions
- `PUT /api/v1/subscriptions/:subscriptionId` - Update subscription
- `DELETE /api/v1/subscriptions/:subscriptionId` - Cancel subscription
- `GET /api/v1/subscriptions/count/active` - Get active subscriptions count

### Promotional Codes
- `POST /api/v1/promotions` - Create promotional code
- `GET /api/v1/promotions/:promoId` - Get promotional code by ID
- `GET /api/v1/promotions/code/:code` - Get promotional code by code
- `GET /api/v1/promotions` - Get all promotional codes
- `PUT /api/v1/promotions/:promoId` - Update promotional code
- `DELETE /api/v1/promotions/:promoId` - Delete promotional code
- `POST /api/v1/promotions/:promoId/deactivate` - Deactivate promotional code
- `GET /api/v1/promotions/:promoId/statistics` - Get promo code statistics

## Environment Variables

| Variable | Description |
|----------|-------------|
| PORT | Server port (default: 3000) |
| NODE_ENV | Environment mode (development/production) |
| DATABASE_URL | PostgreSQL connection string |
| STRIPE_SECRET_KEY | Stripe secret key |
| STRIPE_PUBLISHABLE_KEY | Stripe publishable key |
| STRIPE_WEBHOOK_SECRET | Stripe webhook secret |
| POSTHOG_API_KEY | PostHog API key |
| POSTHOG_HOST | PostHog host URL |
| JWT_SECRET | JWT secret key |
| LOG_LEVEL | Log level (info, debug, etc.) |
| ALLOWED_ORIGINS | CORS allowed origins |

## Usage Tracking

The system tracks usage events for AI models and cloud features through API endpoints. Each usage event includes:

- User ID
- Model ID or feature type
- Usage amount
- Usage unit
- Metadata

Usage events are stored in the database and sent to PostHog for analytics.

## Billing Models

### Per-Model Pricing

Different prices for different AI models:
- GPT-4: $0.002 per token
- GPT-3.5-turbo: $0.0001 per token
- Claude-3-opus: $0.015 per token
- Claude-3-sonnet: $0.003 per token
- DALL-E-3: $0.04 per image

### Cloud-Consumption Pricing

Cloud features with separate billing:
- Cloud storage: $0.02 per GB-hour
- API calls: $0.001 per call
- Processing time: $0.10 per hour

### Trial Extensions

Flexible trial extensions for enterprise prospects with custom durations.

### Promotional Codes

Campaign-based discounts and trials with configurable discount types (percentage or fixed) and expiry dates.

## Webhook Handling

Stripe webhooks are processed with idempotency and retry logic to ensure reliable payment processing.

## Audit Logging

All important actions are logged for compliance purposes, including user actions, system actions, and security events.

## Testing

Run tests with:
```bash
npm run test
```

Run tests with coverage:
```bash
npm run test:coverage
```

## Deployment

The application can be deployed using Docker and Docker Compose.

## Contributing

Please refer to the contributing guidelines for information on how to contribute to this project.

## License

This project is licensed under the MIT License.
