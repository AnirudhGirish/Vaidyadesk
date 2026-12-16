# Security policy

This software stores medical and financial records, so security reports are taken seriously.

## Reporting a vulnerability

Please **do not open a public issue.** Use GitHub's
[private vulnerability reporting](https://docs.github.com/en/code-security/security-advisories/guidance-on-reporting-and-writing-information-about-vulnerabilities/privately-reporting-a-security-vulnerability)
("Report a vulnerability" under this repository's *Security* tab) with:

- what an attacker could do, and under which role (signed out, front desk, doctor);
- steps to reproduce;
- the version or commit you tested.

You will get a reply within a few days. Please give us reasonable time to fix the issue before
disclosing it.

## Scope notes for people running a clinic

- Keep `SUPABASE_SERVICE_ROLE_KEY` server-side only; anyone with it can read every record.
- Set `SETUP_TOKEN` (or finish setup locally) before a fresh deployment is reachable online.
- Apply new releases promptly: the setup screen tells you when the database needs updating.
