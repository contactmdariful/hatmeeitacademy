<?php

namespace App\Http\Controllers;

use App\Support\Gateways;
use Illuminate\Http\Request;

/** Gateway redirects land here. Query params are untrusted: payment is always verified with the gateway API. */
class PaymentCallbackController extends Controller
{
    private function redirect(Request $request, ?string $orderNumber, ?string $result)
    {
        $target = '/payment/failed';
        if ($orderNumber) {
            $ok = in_array($result, ['paid', 'already_paid'], true);
            $target = '/payment/'.($ok ? 'success' : 'failed').'?order='.rawurlencode($orderNumber).'&reason='.$result;
        }
        return redirect()->to($request->getSchemeAndHttpHost().$target);
    }

    public function bkash(Request $request)
    {
        $paymentId = (string) $request->query('paymentID', '');
        $order = $result = null;
        if (preg_match('/^[\w-]{5,100}$/', $paymentId)) {
            try {
                ['orderNumber' => $order, 'result' => $result] = Gateways::verifyBkash($paymentId);
            } catch (\Throwable $e) {
                report($e);
            }
        }
        return $this->redirect($request, $order, $result);
    }

    public function paystation(Request $request)
    {
        $invoice = (string) $request->input('invoice_number', '');
        $status = (string) $request->input('status', '');
        $order = $result = null;
        if (preg_match('/^HIA-[\w-]{4,40}$/', $invoice)) {
            try {
                ['orderNumber' => $order, 'result' => $result] = Gateways::verifyPaystation($invoice, $status);
            } catch (\Throwable $e) {
                report($e);
            }
        }
        if ($request->isMethod('POST')) {
            return response('ok');
        }
        return $this->redirect($request, $order, $result);
    }
}
