# Travel Planner Frontend

Modern Next.js 15 frontend application for the Travel Planner platform with comprehensive logging and state management.

## Features

- ✅ **Next.js 15** with App Router
- ✅ **TypeScript** for type safety
- ✅ **Tailwind CSS** for styling
- ✅ **React Query** for server state management
- ✅ **Axios** with interceptors for API calls
- ✅ **Comprehensive Logging** - All user actions, API calls, and errors logged
- ✅ **Toast Notifications** with Sonner
- ✅ **Form Handling** with React Hook Form & Zod validation

## Getting Started

### Prerequisites

- Node.js 18+ installed
- Backend API running on http://localhost:3000

### Installation

```bash
# Install dependencies
npm install

# or
yarn install
```

### Environment Variables

Create a `.env.local` file in the root directory:

```env
NEXT_PUBLIC_API_URL=http://localhost:3000
```

### Development

```bash
# Run development server
npm run dev

# or
yarn dev
```

Open [http://localhost:3001](http://localhost:3001) to view the app.

### Build for Production

```bash
# Build the application
npm run build

# Start production server
npm start
```

## Logging System

The frontend includes a comprehensive logging system that logs:

### ✅ **User Actions**
- Button clicks
- Navigation
- Form submissions
- Authentication events

### ✅ **API Interactions**
- Request details (method, URL, params)
- Response status and timing
- Error handling
- Request/response data (in development)

### ✅ **Application Events**
- Component mount/unmount
- State changes
- Page visibility
- Online/offline status
- Unhandled errors

### ✅ **Performance Metrics**
- Page load times
- API response times
- Component render times

### Example Usage

```typescript
import { logger } from '@/lib/logger';

// Log user action
logger.userAction('Button clicked', 'Create Trip');

// Log with context
logger.info('Trip created', {
  component: 'TripForm',
  action: 'CREATE_TRIP',
  tripId: trip.id
});

// Log error
logger.error('Failed to save trip', {
  component: 'TripForm'
}, error);

// Log API request (automatic with axios interceptor)
// logger.apiRequest('POST', '/trips');
// logger.apiResponse('POST', '/trips', 201, 345);
```

## Project Structure

```
frontend/
├── app/                      # Next.js App Router
│   ├── layout.tsx           # Root layout
│   ├── page.tsx             # Home page
│   ├── providers.tsx        # React Query & global providers
│   └── globals.css          # Global styles
├── lib/                     # Utilities
│   ├── logger.ts            # Comprehensive logging system
│   └── api-client.ts        # Axios instance with interceptors
├── components/              # Reusable components (to be added)
├── hooks/                   # Custom React hooks (to be added)
├── types/                   # TypeScript types (to be added)
└── public/                  # Static assets
```

## Console Logging

Open browser DevTools console to see:

🔍 **Debug** - Development only, detailed debugging info
ℹ️ **Info** - General information
⚠️ **Warning** - Warning messages
❌ **Error** - Error messages (sent to remote logging in production)
✅ **Success** - Success messages

Each log includes:
- Timestamp
- Log level
- Component name (if applicable)
- Action type
- Message
- Additional data

## Next Steps

1. Install dependencies: `npm install`
2. Start backend server (port 3000)
3. Start frontend: `npm run dev`
4. Open http://localhost:3001
5. Check browser console for logs!

## Building Additional Features

When adding new features, remember to add logging:

```typescript
// In your component
useEffect(() => {
  logger.componentMount('YourComponent');
  logger.info('Component initialized', {
    component: 'YourComponent',
    action: 'INIT'
  });

  return () => {
    logger.componentUnmount('YourComponent');
  };
}, []);

// Log user actions
const handleClick = () => {
  logger.userAction('Button clicked', 'Your action description', {
    component: 'YourComponent'
  });
  // Your logic here
};
```

## Contributing

Follow the logging patterns established in this project for consistency.
