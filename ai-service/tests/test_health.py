def test_health_ok(client_factory):
    with client_factory(gemini_api_key="abc") as client:
        res = client.get("/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["gemini_configured"] is True
    assert body["prompt_version"] == "v1"


def test_docs_available(client_factory):
    with client_factory() as client:
        assert client.get("/docs").status_code == 200
        assert "/parse-order" in client.get("/openapi.json").json()["paths"]


def test_timeout_di_bawah_minimum_dinaikkan():
    from tests.conftest import make_settings

    assert make_settings(gemini_timeout_ms=7000).gemini_timeout_ms == 10000
    assert make_settings(gemini_timeout_ms=20000).gemini_timeout_ms == 20000
