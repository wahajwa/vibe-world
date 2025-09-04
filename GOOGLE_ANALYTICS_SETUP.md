# Google Analytics 4 Authentication Setup

This application supports two methods for connecting to Google Analytics 4:

1. **Google OAuth 2.0** (Recommended) - Easy setup, users sign in with their Google account
2. **Service Account** - For programmatic access, requires more setup

## Method 1: Google OAuth 2.0 (Recommended)

### Step 1: Create OAuth 2.0 Credentials

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Select your project or create a new one
3. Enable the required APIs:
   - Go to "APIs & Services" > "Library"
   - Search for and enable "Google Analytics Data API"
   - Search for and enable "Google Analytics Reporting API"

4. Create OAuth 2.0 credentials:
   - Go to "APIs & Services" > "Credentials"
   - Click "Create Credentials" > "OAuth 2.0 Client IDs"
   - Choose "Web application"
   - Add authorized redirect URIs:
     - For development: `http://localhost:8080/api/auth/google/callback`
     - For production: `https://yourdomain.com/api/auth/google/callback`

5. Download the credentials and note the Client ID and Client Secret

### Step 2: Configure Environment Variables

Create a `.env` file in your project root:

```env
GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your-client-secret
PRODUCTION_URL=https://yourdomain.com  # Only needed for production
```

### Step 3: User Setup

Users need:
1. A Google account with access to the GA4 property
2. At least "Viewer" permissions on the GA4 property
3. The GA4 Property ID (found in GA4 Admin > Property Settings)

### How It Works

1. User enters their GA4 Property ID
2. User clicks "Sign in with Google"
3. Google OAuth consent screen appears
4. User grants permissions
5. Application receives access tokens
6. Tokens are automatically refreshed as needed

## Method 2: Service Account

### Step 1: Create Service Account

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Select your project
3. Go to "IAM & Admin" > "Service Accounts"
4. Click "Create Service Account"
5. Fill in the details and create
6. Click on the created service account
7. Go to "Keys" tab > "Add Key" > "Create New Key" > "JSON"
8. Download the JSON file

### Step 2: Grant GA4 Access

1. Open Google Analytics 4
2. Go to Admin > Property > Property Access Management
3. Click "+" to add users
4. Add the service account email (from the JSON file)
5. Grant "Viewer" permissions

### Step 3: User Setup

Users need:
1. The service account JSON file
2. The GA4 Property ID

### How It Works

1. User enters GA4 Property ID
2. User pastes the service account JSON
3. Application validates credentials
4. JWT tokens are generated for API access

## Comparison

| Feature | OAuth 2.0 | Service Account |
|---------|-----------|-----------------|
| Setup Difficulty | Easy | Moderate |
| User Experience | Excellent | Technical |
| Credentials Management | Automatic | Manual |
| Token Refresh | Automatic | Not needed |
| Best For | End users | Developers/automation |

## Troubleshooting

### OAuth Issues

- **"OAuth not configured"**: Check environment variables
- **"Invalid redirect URI"**: Ensure callback URL matches Google Cloud Console
- **"Insufficient permissions"**: User needs GA4 property access

### Service Account Issues

- **"Invalid JSON"**: Check JSON format and completeness
- **"Access denied"**: Ensure service account has GA4 property access
- **"Invalid property"**: Verify GA4 Property ID is correct

## Security Notes

- OAuth tokens are stored in memory only (not persistent)
- Service account keys are stored in memory only
- All credentials are cleared when user disconnects
- Use HTTPS in production for OAuth callbacks
