"""Read-only redacted environment, database, schema, and provider preflight check for Lifeline."""

import argparse
import json
import sys

from app.db.session import SessionLocal
from app.services.lifeline_ops import run_preflight


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pretty", action="store_true", help="Pretty-print JSON output")
    args = parser.parse_args()

    with SessionLocal() as db:
        exit_code, report = run_preflight(db)

    print(json.dumps(report, indent=2 if args.pretty else None, sort_keys=True))
    return exit_code


if __name__ == "__main__":
    sys.exit(main())
