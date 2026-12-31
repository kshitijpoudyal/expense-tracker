# Supabase email templates

Paste these into Supabase > Authentication > Email Templates (switch the editor to Source). They are not applied automatically.

| Template | Subject | File |
| --- | --- | --- |
| Reset Password | `Your Kay Money password reset code` | `reset-password.html` |

The app's "Forgot password?" screen asks for the `{{ .Token }}` code, so the reset email has no link.

## Sending through Resend (custom SMTP)

Supabase's built-in email sender is rate limited to a few emails an hour, so use your own SMTP for real users.

1. In Resend, add and verify your sending domain, then create an API key with sending access.
2. In Supabase > Authentication > Emails > SMTP Settings, turn on custom SMTP and fill in:
   - Host: `smtp.resend.com`
   - Port: `465`
   - Username: `resend`
   - Password: your Resend API key (keep it out of this repo)
   - Sender email: an address on the verified domain, for example `no-reply@yourdomain.com`
   - Sender name: `Kay Money`
3. Save, then raise the email rate limit under Authentication > Rate Limits if needed.
4. Test with "Forgot password?" in the app.

If "Forgot password?" fails after a long wait, Supabase is timing out while it talks to the SMTP server. Check the host and port above first, then Logs > Auth in Supabase for the exact cause. The app only says it could not send the email.
