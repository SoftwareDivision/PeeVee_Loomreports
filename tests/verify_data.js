const BASE_URL = 'http://localhost:5178';
const ADMIN_CREDENTIALS = {
    email: 'admin@peevee.com',
    password: 'Admin@123'
};

async function verify() {
    console.log('--- Verifying Data Logic ---');

    // 1. Login
    const loginRes = await fetch(`${BASE_URL}/api/Auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(ADMIN_CREDENTIALS)
    });
    const { token } = await loginRes.json();
    const headers = { 'Authorization': `Bearer ${token}` };

    // 2. Fetch Group-wise Report
    const today = new Date().toISOString().split('T')[0];
    const res = await fetch(`${BASE_URL}/api/Reports/group-wise?date=${today}`, { headers });
    const data = await res.json();

    console.log(`[*] Date: ${today}`);
    console.log(`[*] Plant Unit UPDT: ${data.plantUnitUpToDate} (Should be sum of Today values for the month)`);

    console.log('\n[*] Checking Group Efficiency Calculations:');
    data.groups.forEach(group => {
        const avgOfShifts = (group.shiftA.totalEfficiency + group.shiftB.totalEfficiency + group.shiftC.totalEfficiency) / 3;
        const displayed = group.averageEfficiency.today;
        const diff = Math.abs(avgOfShifts - displayed);

        console.log(`  - Group: ${group.groupName}`);
        console.log(`    Shift A Total Eff: ${group.shiftA.totalEfficiency}`);
        console.log(`    Shift B Total Eff: ${group.shiftB.totalEfficiency}`);
        console.log(`    Shift C Total Eff: ${group.shiftC.totalEfficiency}`);
        console.log(`    Avg of Shifts: ${avgOfShifts.toFixed(2)}`);
        console.log(`    Displayed Today Avg Eff: ${displayed}`);
        
        if (diff < 0.1) {
            console.log('    ✅ MATCH');
        } else {
            console.log('    ❌ MISMATCH');
        }
    });

    console.log('\n[*] Checking E-Shed & Jacquard Efficiency Calculations:');
    const eshedRes = await fetch(`${BASE_URL}/api/Reports/e-shed-jacquard?date=${today}`, { headers });
    const eshedData = await eshedRes.json();

    eshedData.groups.forEach(group => {
        const displayed = group.averageEfficiency.today;
        console.log(`  - Type: ${group.groupName}`);
        console.log(`    Shift A Total Eff: ${group.shiftA.totalEfficiency}`);
        console.log(`    Shift B Total Eff: ${group.shiftB.totalEfficiency}`);
        console.log(`    Shift C Total Eff: ${group.shiftC.totalEfficiency}`);
        console.log(`    Displayed Today Avg Eff: ${displayed}`);
        // In E-Shed, Today Eff is TodayEff + LossEff from weighted detention logic.
    });
}

verify();
