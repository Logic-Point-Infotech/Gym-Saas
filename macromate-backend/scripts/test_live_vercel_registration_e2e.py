import urllib.request
import json
import time

print("Waiting 12 seconds for Vercel deployment...")
time.sleep(12)

base_url = "https://gym-saas-src.vercel.app/api"

test_email = f"vercel_athlete_{int(time.time())}@vyayamai.com"
test_password = "password123"
test_name = "Vercel Live Registered Athlete"

print(f"\n1. Registering new member on Live Vercel API ({test_email})...")
reg_payload = {
    "name": test_name,
    "email": test_email,
    "password": test_password,
    "age": 27,
    "gender": "male",
    "height_cm": 180,
    "weight_kg": 77,
    "fitness_goal": "muscle_gain",
    "role": "client"
}

req = urllib.request.Request(
    f"{base_url}/auth/register",
    data=json.dumps(reg_payload).encode('utf-8'),
    headers={'Content-Type': 'application/json', 'User-Agent': 'Vyayamai-Tester'},
    method='POST'
)

try:
    with urllib.request.urlopen(req, timeout=20) as resp:
        body = json.loads(resp.read().decode('utf-8'))
        print(f"Status: {resp.status}")
        print("Registration Response User ID:", body['user']['id'])
        print("Generated Member ID:", body['user']['member_id'])

        member_id = body['user']['member_id']
        token = body['token']

        print(f"\n2. Logging in as newly registered Member ID ({member_id})...")
        login_payload = {
            "member_id": member_id,
            "password": test_password,
            "portal_role": "client"
        }
        login_req = urllib.request.Request(
            f"{base_url}/auth/login",
            data=json.dumps(login_payload).encode('utf-8'),
            headers={'Content-Type': 'application/json', 'User-Agent': 'Vyayamai-Tester'},
            method='POST'
        )
        with urllib.request.urlopen(login_req, timeout=20) as login_resp:
            login_body = json.loads(login_resp.read().decode('utf-8'))
            print(f"Login Status: {login_resp.status}")
            print("Login User ID:", login_body['user']['id'])
            print("Login Member ID:", login_body['user']['member_id'])

        print(f"\n3. Validating Session /GET /auth/me...")
        me_req = urllib.request.Request(
            f"{base_url}/auth/me",
            headers={'Authorization': f"Bearer {token}", 'User-Agent': 'Vyayamai-Tester'},
            method='GET'
        )
        with urllib.request.urlopen(me_req, timeout=20) as me_resp:
            me_body = json.loads(me_resp.read().decode('utf-8'))
            print(f"Me Status: {me_resp.status}")
            print("Session User:", me_body['user'])

        print("\n🎉 LIVE VERCEL PRODUCTION API REGISTRATION & LOGIN TEST PASSED 100%!")

except Exception as e:
    print(f"❌ Error testing Vercel API: {e}")

