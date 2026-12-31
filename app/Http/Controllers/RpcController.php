<?php

namespace App\Http\Controllers;

use App\Rpc\Ctx;
use App\Rpc\Registry;
use App\Rpc\RpcException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\ValidationException;

class RpcController extends Controller
{
    private const WRITE = '/^(save|update|create|delete|upsert|publish|unpublish|set|toggle|reorder|upload|import|archive|restore|remove|add|duplicate|move|schedule|bulk)/i';

    public function __invoke(Request $request): JsonResponse
    {
        $id = (string) $request->input('id', '');
        $handler = Registry::handlers()[$id] ?? null;
        if (! $handler) {
            $known = in_array($id, Registry::inventory()['all'], true);
            return $this->fail($known ? "Not yet ported: {$id}" : 'Unknown request', $known ? 501 : 404);
        }

        $user = Auth::user();
        if (in_array($id, Registry::inventory()['auth'], true) && ! $user) {
            return $this->fail('Unauthorized', 401);
        }

        try {
            $result = $handler(new Ctx($user?->getAuthIdentifier(), ['request' => $request]), $request->hasFile('file') ? $request : $request->input('data'));
            // A signed-in write may change public content: drop the cached first-paint data.
            if ($user && preg_match(self::WRITE, substr($id, strrpos($id, ':') + 1))) {
                \App\Support\Boot::bump();
                self::auditStaffWrite($user->getAuthIdentifier(), $id, $request->input('data'));
            }
            return response()->json(['result' => $result], 200, [], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRESERVE_ZERO_FRACTION);
        } catch (RpcException $e) {
            // An expired login looks like "no permission" to the handlers; tell the browser the truth so it can send the person back to sign in.
            if ($e->status === 403 && ! $user) {
                return $this->fail('Unauthorized', 401);
            }
            return $this->fail($e->getMessage(), $e->status);
        } catch (ValidationException $e) {
            return $this->fail($e->validator->errors()->first() ?: 'Invalid input', 422);
        } catch (\Throwable $e) {
            report($e); // → ErrorAlerts via bootstrap/app.php
            $request->attributes->set('rpc_id', $id);
            return $this->fail(config('app.debug') ? $e->getMessage() : 'Something went wrong. Please try again.', 500);
        }
    }

    /** Every write by staff/mentors lands in the audit log (field names only, never values, so secrets stay out). */
    private static function auditStaffWrite(string $uid, string $id, $data): void
    {
        try {
            if (str_starts_with($id, 'auth:') || str_contains($id, 'saveWatch') || str_contains($id, 'saveNote')) {
                return;
            }
            $ctx = new Ctx($uid);
            if ($ctx->isStudentOnly()) {
                return;
            }
            \Illuminate\Support\Facades\DB::table('audit_logs')->insert(['actor_id' => $uid, 'action' => 'admin.'.substr($id, strrpos($id, ':') + 1), 'entity_type' => 'rpc', 'entity_id' => is_array($data) && isset($data['id']) && is_string($data['id']) && strlen($data['id']) <= 36 ? $data['id'] : null,
                'details' => json_encode(['rpc' => $id, 'fields' => is_array($data) ? array_slice(array_keys($data), 0, 20) : []])]);
        } catch (\Throwable) {
        }
    }

    private function fail(string $message, int $status): JsonResponse
    {
        return response()->json(['error' => ['message' => $message, 'status' => $status]], $status);
    }
}
