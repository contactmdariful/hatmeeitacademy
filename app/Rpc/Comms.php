<?php

namespace App\Rpc;

/** Entry points to the notification outbox. Filled in when the comms module is ported. */
class Comms
{
    public static function notify(string $template, string $userId, string $eventKey, array $vars = []): void
    {
        // Ported with lib/server/comms.server.ts (outbox + Resend/BulkSMS dispatch).
    }

    public static function staffEnrollment(string $enrollmentId): void
    {
        // Ported with lib/server/staff-email.server.ts.
    }

    public static function passwordReset(\App\Models\User $user, string $token): void
    {
        // Ported with the comms module: sends the reset link {APP_URL}/reset-password?token=...&email=...
    }
}
