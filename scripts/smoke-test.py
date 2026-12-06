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
    scheduler_client = build_opener(HTTPCookieProcessor(CookieJar()))
    referral_client = build_opener(HTTPCookieProcessor(CookieJar()))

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

    # 1. Create Scheduler
    sched_account = {
        "fullName": "Smoke Test Scheduler",
        "email": f"scheduler-{suffix}@example.invalid",
        "password": secrets.token_hex(24),
        "role": "SCHEDULER",
    }
    sched_created = request(admin, "POST", "/api/admin/staff", 201, sched_account, token)["staff"]

    request(scheduler_client, "POST", "/api/auth/login", 200, {
        "email": sched_account["email"], "password": sched_account["password"],
    })
    scheduler_token = request(scheduler_client, "GET", "/api/auth/csrf", 200)["token"]

    # 2. Create Referral Staff
    ref_account = {
        "fullName": "Smoke Test Referral Staff",
        "email": f"referral-{suffix}@example.invalid",
        "password": secrets.token_hex(24),
        "role": "REFERRAL_STAFF",
    }
    ref_created = request(admin, "POST", "/api/admin/staff", 201, ref_account, token)["staff"]

    request(referral_client, "POST", "/api/auth/login", 200, {
        "email": ref_account["email"], "password": ref_account["password"],
    })
    referral_token = request(referral_client, "GET", "/api/auth/csrf", 200)["token"]

    # Task with referralRequired = false
    task_non_ref = {
        "patientReference": f"NONREF-{suffix}", "taskTitle": "Routine Schedule",
        "priority": "HIGH", "dueDate": "2030-01-02", "referralRequired": False,
    }
    created_task = request(admin, "POST", "/api/tasks", 201, task_non_ref, token)
    task_id = created_task["id"]
    path = f'/api/tasks/{task_id}'

    # Scheduler update status/dueDate/description -> 200
    updated = request(scheduler_client, "PUT", path, 200, {
        "patientReference": task_non_ref["patientReference"],
        "taskTitle": task_non_ref["taskTitle"],
        "status": "IN_PROGRESS",
        "dueDate": "2030-03-01",
        "description": "Scheduler update"
    }, scheduler_token)
    assert updated["status"] == "IN_PROGRESS"

    # Scheduler changing priority -> 403
    request(scheduler_client, "PUT", path, 403, {**task_non_ref, "priority": "LOW"}, scheduler_token)
    # Scheduler changing referralRequired -> 403
    request(scheduler_client, "PUT", path, 403, {**task_non_ref, "referralRequired": True}, scheduler_token)

    # Referral staff trying to update non-referral task -> 403
    request(referral_client, "PUT", path, 403, {**task_non_ref, "status": "COMPLETED"}, referral_token)

    # Task with referralRequired = true
    task_ref = {
        "patientReference": f"REF-{suffix}", "taskTitle": "Specialty Referral",
        "priority": "HIGH", "dueDate": "2030-02-01", "referralRequired": True,
    }
    ref_task_obj = request(admin, "POST", "/api/tasks", 201, task_ref, token)
    ref_path = f'/api/tasks/{ref_task_obj["id"]}'

    # Referral staff updating referral task -> 200
    updated_ref = request(referral_client, "PUT", ref_path, 200, {
        "patientReference": task_ref["patientReference"],
        "taskTitle": task_ref["taskTitle"],
        "status": "COMPLETED",
        "dueDate": task_ref["dueDate"],
        "referralRequired": True,
        "description": "Referral coordinated successfully"
    }, referral_token)
    assert updated_ref["status"] == "COMPLETED"

    # Admin deletes tasks
    request(admin, "DELETE", path, 200, csrf=token)
    request(admin, "DELETE", ref_path, 200, csrf=token)

    # Clean up staff accounts
    request(admin, "DELETE", f'/api/admin/staff/{sched_created["id"]}', 200, csrf=token)
    request(admin, "DELETE", f'/api/admin/staff/{ref_created["id"]}', 200, csrf=token)

    request(scheduler_client, "POST", "/api/auth/logout", 200, csrf=scheduler_token)
    request(referral_client, "POST", "/api/auth/logout", 200, csrf=referral_token)
    print("Smoke test passed successfully!")


if __name__ == "__main__":
    main()
