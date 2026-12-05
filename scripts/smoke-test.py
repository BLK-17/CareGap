"""Exercise CareGap against a running instance and a disposable database."""
import json
import os
import secrets
from http.cookiejar import CookieJar
from urllib.error import HTTPError
from urllib.request import HTTPCookieProcessor, Request, build_opener

BASE = os.environ.get("CAREGAP_TEST_URL", "http://127.0.0.1:8080").rstrip("/")


def request(client, method, path, expected, data=None, csrf=None):
    headers = {"Content-Type": "application/json"} if data is not None else {}
    if csrf:
        headers["X-XSRF-TOKEN"] = csrf
    req = Request(BASE + path, json.dumps(data).encode() if data is not None else None,
                  headers, method=method)
    try:
        response = client.open(req, timeout=10)
    except HTTPError as error:
        response = error
    with response:
        body = response.read()
        assert response.code == expected, f"{method} {path}: {response.code}, expected {expected}"
        print(f"{method} {path}: {expected}")
        if response.headers.get_content_type() == "application/json" and body:
            return json.loads(body)
        return body


def main():
    admin = build_opener(HTTPCookieProcessor(CookieJar()))
    staff = build_opener(HTTPCookieProcessor(CookieJar()))
    assert b"<title>CareGap</title>" in request(admin, "GET", "/", 200)
    assert request(admin, "GET", "/api/health", 200)["status"] == "UP"
    request(admin, "GET", "/api/tasks", 403)

    email = os.environ["CAREGAP_ADMIN_EMAIL"]
    request(admin, "POST", "/api/auth/login", 401, {"email": email, "password": secrets.token_hex(24)})
    admin_profile = request(admin, "POST", "/api/auth/login", 200, {
        "email": email, "password": os.environ["CAREGAP_ADMIN_PASSWORD"],
    })["staff"]
    assert admin_profile["role"] == "ADMIN"
    assert request(admin, "GET", "/api/auth/me", 200)["staff"] == admin_profile
    token = request(admin, "GET", "/api/auth/csrf", 200)["token"]
    request(admin, "GET", "/api/admin/staff", 200)

    suffix = secrets.token_hex(6)
    account = {
        "fullName": "Smoke Test Coordinator",
        "email": f"coordinator-{suffix}@example.invalid",
        "password": secrets.token_hex(24),
        "role": "COORDINATOR",
    }
    created = request(admin, "POST", "/api/admin/staff", 201, account, token)["staff"]
    assert created["email"] == account["email"] and "passwordHash" not in created
    request(admin, "POST", "/api/admin/staff", 400, account, token)
    request(staff, "POST", "/api/auth/login", 200, {
        "email": account["email"], "password": account["password"],
    })
    request(staff, "GET", "/api/admin/staff", 403)
    staff_token = request(staff, "GET", "/api/auth/csrf", 200)["token"]

    task = {
        "patientReference": f"SYNTHETIC-{suffix}", "taskTitle": "Test follow-up",
        "priority": "HIGH", "dueDate": "2030-01-02", "referralRequired": True,
    }
    request(staff, "POST", "/api/tasks", 403, task)
    request(staff, "POST", "/api/tasks", 400, {**task, "dueDate": "bad date"}, staff_token)
    created_task = request(staff, "POST", "/api/tasks", 201, task, staff_token)
    assert created_task["status"] == "PENDING" and created_task["referralRequired"]
    path = f'/api/tasks/{created_task["id"]}'
    assert request(staff, "GET", path, 200)["dueDate"] == task["dueDate"]
    assert any(item["id"] == created_task["id"] for item in request(staff, "GET", "/api/tasks", 200))
    updated = request(staff, "PUT", path, 200, {**task, "status": "COMPLETED"}, staff_token)
    assert updated["status"] == "COMPLETED"

    # Test task permanent deletion (DELETE /api/tasks/{id})
    temp_task = request(staff, "POST", "/api/tasks", 201, {"patientReference": "TEMP-1", "taskTitle": "Temp Task"}, staff_token)
    temp_task_id = temp_task["id"]
    assert request(staff, "DELETE", f"/api/tasks/{temp_task_id}", 200, csrf=staff_token)["id"] == str(temp_task_id)
    request(staff, "GET", f"/api/tasks/{temp_task_id}", 404)

    # Test staff removal (DELETE /api/admin/staff/{id})
    staff_id = created["id"]
    assert request(admin, "DELETE", f"/api/admin/staff/{staff_id}", 200, csrf=token)["id"] == str(staff_id)
    request(admin, "GET", f"/api/admin/staff", 200) # verify staff list doesn't fail

    request(staff, "GET", "/api/tasks/0", 404)
    request(staff, "POST", "/api/auth/logout", 200, csrf=staff_token)
    request(staff, "GET", "/api/auth/me", 403)


if __name__ == "__main__":
    main()
