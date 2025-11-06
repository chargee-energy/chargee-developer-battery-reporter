# Chargee Developer Battery Reporter

A Next.js frontend application for providing home battery advice based on historical household consumption data from smart meters using the Chargee Ampere API.

## Features

- User authentication with email and password
- Group selection from available groups
- Address selection with Sparky device information
- 15-minute interval energy consumption data visualization
- Interactive charts showing energy consumption patterns

## Getting Started

### Option 1: Using Docker (Recommended)

#### Development Mode
```bash
docker-compose -f docker-compose.dev.yml up
```

#### Production Mode
```bash
docker-compose up --build
```

The application will be available at [http://localhost:3000](http://localhost:3000)

### Option 2: Local Development

#### Installation

```bash
npm install
```

#### Development

Run the development server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

#### Build

Build the application for production:

```bash
npm run build
```

Start the production server:

```bash
npm start
```

## Deployment

### Heroku Deployment

#### Prerequisites
- Heroku CLI installed ([Install Heroku CLI](https://devcenter.heroku.com/articles/heroku-cli))
- Heroku account

#### Deploy to Heroku

1. **Login to Heroku:**
```bash
heroku login
```

2. **Create a new Heroku app:**
```bash
heroku create your-app-name
```

3. **Deploy:**
```bash
git push heroku main
```

Or if you're using a different branch:
```bash
git push heroku your-branch:main
```

4. **Open your app:**
```bash
heroku open
```

#### Using Heroku Git (Alternative)

If you prefer to use Heroku Git directly:

```bash
heroku git:remote -a your-app-name
git push heroku main
```

The application will be automatically built and deployed. The `Procfile` tells Heroku to run `npm start` which starts the Next.js production server.

## API Integration

The application integrates with the Chargee Ampere API at:
- Base URL: `https://ampere.prod.thunder.chargee.io/api/v2`

### Authentication Flow

1. Login via `/api/v2/auth/login` with email and password
2. Receive `accessToken` which is stored and used as Bearer token for subsequent requests
3. Access token is persisted in localStorage

### Available Endpoints

- `GET /api/v2/groups` - Get all groups the user can access
- `GET /api/v2/groups/{group_uuid}/addresses` - Get addresses for a specific group
- `GET /api/v2/addresses/{address_uuid}/electricity/p4/15min?date=yyyy-MM-dd` - Get 15-minute energy data

## Technology Stack

- **Next.js 14** - React framework with App Router
- **TypeScript** - Type safety
- **Tailwind CSS** - Styling
- **Recharts** - Data visualization
- **Axios** - HTTP client
- **date-fns** - Date formatting

## Project Structure

```
├── app/
│   ├── layout.tsx          # Root layout
│   ├── page.tsx            # Main dashboard page
│   └── globals.css         # Global styles
├── lib/
│   └── chargee-api.ts      # API client service
└── package.json
```

