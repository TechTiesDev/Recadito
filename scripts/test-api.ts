import fetch from 'node-fetch';

async function testApi() {
  const baseUrl = 'http://localhost:3000';
  console.log('Testing GET /api/staff...');
  
  // NOTE: This will fail with 401 because we have no session cookie.
  // We need to bypass auth or just test the setUserRole directly.
}

testApi();
