async function test() {
  const loginRes = await fetch('http://127.0.0.1:4000/api/v1/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'admin@couplerh.com.br',
      password: 'Admin@CoupleRH2026!'
    })
  });
  const loginData = await loginRes.json();
  const token = loginData.accessToken || loginData.access_token;

  const biRes = await fetch('http://127.0.0.1:4000/api/v1/bi/dashboard-executive?company_id=b0000000-0000-0000-0000-000000000001', {
    headers: {
      'Authorization': `Bearer ${token}`
    }
  });
  const biData = await biRes.json();
  console.log('[BI STATUS]', biRes.status);
  console.log('[BI FULL DATA]', JSON.stringify(biData, null, 2));
}

test();
