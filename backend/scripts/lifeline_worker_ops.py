"""Operator CLI for inspecting Lifeline worker health and recovering stuck leases safely."""

import argparse
import json
import sys

from app.db.session import SessionLocal
from app.services.lifeline_ops import (
    collect_lifeline_metrics,
    recover_stuck_worker_state,
    requeue_exhausted_invites,
)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--status", action="store_true", help="Print aggregate redacted worker/queue metrics")
    group.add_argument("--recover", action="store_true", help="Release expired worker and invite leases")
    group.add_argument("--requeue-exhausted", action="store_true", help="Requeue active EXHAUSTED invites")
    parser.add_argument("--force", action="store_true", help="With --recover, release even unexpired leases")
    parser.add_argument("--limit", type=int, default=50, help="Max invites to requeue (1..200)")
    args = parser.parse_args()

    with SessionLocal() as db:
        if args.status:
            out = collect_lifeline_metrics(db)
        elif args.recover:
            out = recover_stuck_worker_state(db, force=args.force)
        else:
            count = requeue_exhausted_invites(db, limit=args.limit)
            out = {"requeuedCount": count}

    print(json.dumps(out, indent=2, sort_keys=True))
    return 0


if __name__ == "__main__":
    sys.exit(main())
