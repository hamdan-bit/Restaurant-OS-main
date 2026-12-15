from urllib.parse import urlparse
import datetime, json

data = json.load(open("tests/fixtures/internal/workspace.json"))
user = data["user"]


def mock(r, url):
    u = urlparse(r.request.url)
    if u.netloc == url.split("//")[1]:
        return r.continue_()
    if u.netloc != "127.0.0.1:54321":
        return r.abort()
    k = u.path.split("/")[-1]
    result = {
        "token": dict(
            user=user,
            token_type="bearer",
            expires_in=3600,
            access_token="local-only",
            refresh_token="fixture",
        ),
        "user": user,
        "is_platform_user": bool(
            r.request.post_data and "required_role" in r.request.post_data
        ),
        "has_tenant_permission": True,
        "restaurants": [dict(data["restaurant"], owner_user_id=user["id"])],
        "orders": [
            dict(
                data["order"],
                id=str(i),
                order_reference="FP-102" + str(i),
                status=s,
                created_at=datetime.datetime.now(datetime.timezone.utc).isoformat(),
            )
            for i, s in enumerate(["RECEIVED", "PREPARING", "READY", "SERVED"])
        ],
    }.get(k, [])
    r.fulfill(
        json=result,
        headers={
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Expose-Headers": "Content-Range",
            "Content-Range": "0-2/3",
            "Access-Control-Allow-Headers": "*",
            "Access-Control-Allow-Methods": "GET,POST,OPTIONS,HEAD",
        },
    )
