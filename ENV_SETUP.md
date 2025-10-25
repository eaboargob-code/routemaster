# Environment Variables Setup

## Required Firebase Configuration

The following environment variables must be set for the application to work properly:

### Firebase Configuration
```bash
NEXT_PUBLIC_FIREBASE_API_KEY=your_api_key_here
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=your_project.firebaseapp.com
NEXT_PUBLIC_FIREBASE_PROJECT_ID=your_project_id
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=your_project.firebasestorage.app
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
NEXT_PUBLIC_FIREBASE_APP_ID=your_app_id
```

### Setup Instructions

1. **Create `.env.local` file** in the project root:
   ```bash
   cp .env.example .env.local
   ```

2. **Get Firebase Configuration**:
   - Go to [Firebase Console](https://console.firebase.google.com/)
   - Select your project
   - Go to Project Settings > General
   - Scroll down to "Your apps" section
   - Copy the configuration values

3. **Update `.env.local`** with your Firebase values

4. **Generate Service Worker**:
   ```bash
   npm run generate:sw
   ```

### Development vs Production

- **Development**: Use `.env.local` for local development
- **Production**: Set environment variables in your hosting platform (Vercel, Netlify, etc.)

### Security Notes

- ✅ **Safe to expose**: `NEXT_PUBLIC_*` variables are safe to expose in the browser
- ❌ **Never commit**: Don't commit `.env.local` or any files containing actual secrets
- 🔒 **Firebase Security**: Actual security is enforced by Firestore rules, not API key secrecy

### Optional Feature Flags

You can also configure optional feature flags:

```bash
# Super Admin Features
NEXT_PUBLIC_FEATURE_SUPER_ADMIN=true
NEXT_PUBLIC_FEATURE_SUPER_ADMIN_WRITES=true

# Core Features
NEXT_PUBLIC_FEATURE_OFFLINE_MODE=true
NEXT_PUBLIC_FEATURE_BULK_OPERATIONS=true
NEXT_PUBLIC_FEATURE_OPTIMISTIC_UPDATES=true

# Development Features
NEXT_PUBLIC_DEBUG_MODE=true
NEXT_PUBLIC_FEATURE_PERFORMANCE_MONITORING=true
```

### Troubleshooting

If you see errors like:
```
[Firebase] Configuration missing. Please set the following environment variables...
```

Make sure all required environment variables are set and restart your development server.