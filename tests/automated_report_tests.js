/**
 * Automated API Test Script for PeeVee Loom Reports
 * Verifies all Core Report endpoints for availability and basic data structure.
 */

const BASE_URL = 'http://localhost:5178';
const ADMIN_CREDENTIALS = {
    email: 'admin@peevee.com',
    password: 'Admin@123'
};

const REPORTS = [
    { title: 'Group-wise', path: '/api/Reports/group-wise' },
    { title: 'E-Shed & Jacquard', path: '/api/Reports/e-shed-jacquard' },
    { title: 'Knotting & Gaitting', path: '/api/Reports/knotting-gaitting' },
    { title: 'Machine-wise', path: '/api/Reports/machine-wise' },
    { title: 'Detention', path: '/api/Reports/detentions' },
    { title: 'Monthly Loom', path: '/api/Reports/monthly-loom' },
    { title: 'Sort Production', path: '/api/Reports/sort-production' },
    { title: 'Sort Wise Production', path: '/api/Reports/sort-wise-production' },
    { title: 'Shift-wise RPM', path: '/api/Reports/shift-wise-rpm' },
    { title: 'Shed-wise Summary', path: '/api/Reports/shed-wise-summary' }
];

async function runTests() {
    console.log('--- Starting Automated Report Tests ---');

    // 1. Login to get Token
    console.log(`[*] Logging in as ${ADMIN_CREDENTIALS.email}...`);
    let token = '';
    try {
        const loginRes = await fetch(`${BASE_URL}/api/Auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(ADMIN_CREDENTIALS)
        });

        if (!loginRes.ok) {
            console.error('[!] Login failed. Status:', loginRes.status);
            process.exit(1);
        }

        const authData = await loginRes.json();
        token = authData.token;
        console.log('[+] Login successful. Token acquired.');
    } catch (err) {
        console.error('[!] Connection Error during login:', err.message);
        process.exit(1);
    }

    // 2. Test each Report
    const headers = {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
    };

    let passedCount = 0;
    let failedEndpoints = [];

    const today = new Date().toISOString().split('T')[0];
    const query = `?date=${today}`;

    for (const report of REPORTS) {
        process.stdout.write(`[*] Testing ${report.title}... `);
        try {
            const res = await fetch(`${BASE_URL}${report.path}${query}`, { headers });

            if (res.ok) {
                const data = await res.json();
                console.log('✅ OK');
                passedCount++;
            } else {
                const text = await res.text();
                console.log(`❌ FAILED (Status: ${res.status})`);
                console.log(`   Response: ${text}`);
                failedEndpoints.push(`${report.title}: ${res.status}`);
            }
        } catch (err) {
            console.log(`❌ ERROR: ${err.message}`);
            failedEndpoints.push(`${report.title}: Error`);
        }
    }

    // 3. Summary
    console.log('\n--- Test Summary ---');
    console.log(`Total: ${REPORTS.length}`);
    console.log(`Passed: ${passedCount}`);
    console.log(`Failed: ${REPORTS.length - passedCount}`);

    if (failedEndpoints.length > 0) {
        console.log('\nFailed Details:');
        failedEndpoints.forEach(f => console.log(`  - ${f}`));
        process.exit(1);
    } else {
        console.log('\nAll report endpoints are reachable and returning data.');
        process.exit(0);
    }
}

runTests();
