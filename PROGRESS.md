Boss, update. 13 temuan, 1 High terbukti + 1 latent High. Putaran ini banyak uji negatif (biar jelas).

TEMUAN:
1. HIGH (7.5) - DoS unauth ami (/api/auth/login object -> crash). Ada rate limit 15menit/IP (XFF gagal), tapi crash tetap.
2. HIGH/CRITICAL RISK - Portainer BE 2.45.4 kebuka 103.129.148.218:9000 (bypass CF, CVE critical fixed 2.45.5, butuh creds).
3. HIGH - PostgreSQL 139.59.244.26:5432 kebuka (MD5, creds gagal).
4. HIGH (butuh akun) - PLANKA 2.1.1 path traversal GHSA-8jqr.
5. MEDIUM - Email relay /api/walkthrough (dari no-reply@kodegiri.com ke alamat pilihan attacker, tanpa rate limit).
6. MEDIUM - User enum crm /password/email (200 vs 422).
7. LOW - Stack trace (/api/walkthrough & /api/auth/login).
8. LOW - expression eval terbatas (math-only).
9. MEDIUM/HIGH - CORS misconfig crm (reflect origin+null+creds+semua method; mitigasi SameSite=Lax, latent High).
10. LOW/MEDIUM - no rate limit CRM login/reset + walkthrough.
11. MEDIUM - Clickjacking AMI (no XFO/CSP; token localStorage -> authenticated framing).
12. LOW - DMARC p=none.
13. LOW - Missing HSTS (crm/ami/project).

PUTARAN INI UJI NEGATIF:
- DOM XSS via URL param (AMI/CRM, dicek Chrome --dump-dom): tidak ada.
- Host-based SSRF ke Portainer/Postgres via Host header: tidak ada.
- Header reflection/cache poisoning (X-Forwarded-Host dkk): tidak ada.
- Open redirect WP: tidak ada.
- SSRF via field walkthrough (webhook.site): tidak ada fetch.
- WP media 178 item: cuma gambar + 3 PDF profile, tidak ada file sensitif.
- PLANKA weak-cred test: burst dibalas 403 (rate-limit CF/PLANKA), single balik 401 normal; no hit.
- AMI timing enum: tidak konsisten (noise), tidak dilaporkan.
- CRM OAuth login: tidak dikonfigurasi.

Kesimpulan: High yang terbukti = DoS AMI. Critical (RCE/ATO) butuh creds Portainer/PLANKA/PG -> bounded test gagal / keblok rate-limit. Kalau mau lanjut ke Critical, opsi: brute-force lebih agresif (risiko lockout + ribut) atau pivot target.
