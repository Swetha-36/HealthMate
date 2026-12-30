"""Synthetic demo only. Creates a cancelled appointment and corresponding audit trail."""
import sys
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from pathlib import Path

import httpx


def main():
    path = ".healthmate-cloud-credentials.tsv" if "--cloud" in sys.argv else ".healthmate-ceo-credentials.tsv"
    accounts = {}
    for row in (Path.home()/path).read_text().splitlines():
        _, email, password = row.split("\t")
        accounts[email.split("@")[0]] = dict(email=email, password=password)
    port = 8020 if "--cloud" in sys.argv else 8019
    with httpx.Client(base_url=f"http://127.0.0.1:{port}/api/v1/", timeout=15, trust_env=False) as client:
        def login(name):
            response = client.post("auth/login", json=accounts[name])
            response.raise_for_status()
            return {"Authorization":"Bearer "+response.json()["token"]}

        def read(url, headers=None):
            response = client.get(url, headers=headers)
            response.raise_for_status()
            return response.json()

        assert len(read("hospitals/nearby?lat=16.50&lng=80.65&radiusKm=25")["hospitals"]) == 5
        assert len(read("doctors")["doctors"]) == 10
        assert client.get("appointments").status_code == 401
        print("PostGIS discovery and anonymous denial passed")
        patients = [login("patient1"),login("patient2")]
        doctor, admin = login("doctor1"), login("admin1")
        assert client.get("doctor-portal/demo_d2/appointments",headers=doctor).status_code == 403
        beds = {"beds":[{"category":"ICU","totalBeds":6,"occupiedBeds":5}]}
        assert client.put("hospitals/demo_h2/beds",headers=admin,json=beds).status_code == 403
        assert client.put("hospitals/demo_h1/beds",headers=patients[0],json=beds).status_code == 403
        print("Scoped hospital and doctor access passed")
        day = date.today()+timedelta(days=8)
        while day.weekday() >= 5:
            day += timedelta(days=1)
        payload = dict(doctorId="demo_d1",hospitalId="demo_h1",date=day.isoformat(),time="10:30",consultationType="In-Person")
        def book(headers):
            return client.post("appointments",headers=headers,json=payload)
        with ThreadPoolExecutor(2) as pool:
            results = list(pool.map(book, patients))
        codes = [r.status_code for r in results]
        assert sorted(codes)==[201,409], codes
        i = codes.index(201)
        result = results[i].json()
        uid = result.get("appointment", result)["id"]
        try:
            assert uid in [a["id"] for a in read("doctor-portal/demo_d1/appointments",doctor)["appointments"]]
            assert uid not in [a["id"] for a in read("appointments",patients[1-i])["appointments"]]
        finally:
            client.post(f"appointments/{uid}/cancel",headers=patients[i],json={}).raise_for_status()
        for headers in patients+[doctor,admin]:
            client.post("auth/logout",headers=headers).raise_for_status()
            assert client.get("auth/me",headers=headers).status_code == 401
        print("Concurrent booking, doctor visibility, patient isolation, cancellation and token revocation passed")


if __name__ == "__main__":
    main()
