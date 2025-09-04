// Quick script to check if environment variables are loaded
console.log('Environment Variables Check:');
console.log('GOOGLE_CLIENT_ID:', process.env.GOOGLE_CLIENT_ID ? 'Set' : 'Missing');
console.log('GOOGLE_CLIENT_SECRET:', process.env.GOOGLE_CLIENT_SECRET ? 'Set' : 'Missing');
console.log('NODE_ENV:', process.env.NODE_ENV);

if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
  console.log('\n❌ Google OAuth credentials are missing!');
  console.log('Please add them to your .env file:');
  console.log('GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com');
  console.log('GOOGLE_CLIENT_SECRET=your-client-secret');
} else {
  console.log('\n✅ Google OAuth credentials are configured!');
}
