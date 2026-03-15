# Surfr Frontend

Modern Next.js 15 frontend application for the Surfr platform with comprehensive logging and state management.

## Features

- âœ… **Next.js 15** with App Router
- âœ… **TypeScript** for type safety
- âœ… **Tailwind CSS** for styling
- âœ… **React Query** for server state management
- âœ… **Axios** with interceptors for API calls
- âœ… **Comprehensive Logging** - All user actions, API calls, and errors logged
- âœ… **Toast Notifications** with Sonner
- âœ… **Form Handling** with React Hook Form & Zod validation

## Getting Started

### Prerequisites

- Node.js 18+ installed
- Backend API running on http://localhost:8000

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
NEXT_PUBLIC_API_URL=http://localhost:8000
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

### âœ… **User Actions**
- Button clicks
- Navigation
- Form submissions
- Authentication events

### âœ… **API Interactions**
- Request details (method, URL, params)
- Response status and timing
- Error handling
- Request/response data (in development)

### âœ… **Application Events**
- Component mount/unmount
- State changes
- Page visibility
- Online/offline status
- Unhandled errors

### âœ… **Performance Metrics**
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
â”œâ”€â”€ app/                      # Next.js App Router
â”‚   â”œâ”€â”€ layout.tsx           # Root layout
â”‚   â”œâ”€â”€ page.tsx             # Home page
â”‚   â”œâ”€â”€ providers.tsx        # React Query & global providers
â”‚   â””â”€â”€ globals.css          # Global styles
â”œâ”€â”€ lib/                     # Utilities
â”‚   â”œâ”€â”€ logger.ts            # Comprehensive logging system
â”‚   â””â”€â”€ api-client.ts        # Axios instance with interceptors
â”œâ”€â”€ components/              # Reusable components (to be added)
â”œâ”€â”€ hooks/                   # Custom React hooks (to be added)
â”œâ”€â”€ types/                   # TypeScript types (to be added)
â””â”€â”€ public/                  # Static assets
```

## Console Logging

Open browser DevTools console to see:

ðŸ” **Debug** - Development only, detailed debugging info
â„¹ï¸ **Info** - General information
âš ï¸ **Warning** - Warning messages
âŒ **Error** - Error messages (sent to remote logging in production)
âœ… **Success** - Success messages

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

