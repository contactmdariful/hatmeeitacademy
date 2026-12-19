<?php

namespace Tests\Unit;

use App\Support\Tracking;
use PHPUnit\Framework\TestCase;

class MetaUserDataTest extends TestCase
{
    public function test_anonymous_visitor_gets_all_available_signals(): void
    {
        $vid = '3d99d52c-3d74-42f1-9f8b-5c47259b7b3f';
        $d = Tracking::metaUserData(null, ['vid' => $vid, 'em' => str_repeat('a', 64), 'ph' => 'not-a-hash'], 'BD', '1.2.3.4', 'UA', 'fb.1.1.2', null, 'https://x.test/?fbclid=IwAR0abcdefghijkl');
        $this->assertSame([hash('sha256', $vid)], $d['external_id']);
        $this->assertSame([hash('sha256', 'bd')], $d['country']);
        $this->assertSame([str_repeat('a', 64)], $d['em']);
        $this->assertArrayNotHasKey('ph', $d);
        $this->assertStringStartsWith('fb.1.', $d['fbc']);
        $this->assertStringEndsWith('.IwAR0abcdefghijkl', $d['fbc']);
        $this->assertSame('1.2.3.4', $d['client_ip_address']);
    }

    public function test_unknown_country_and_bad_visitor_id_are_dropped(): void
    {
        $d = Tracking::metaUserData(null, ['vid' => 'nope'], 'XX', null, 'UA', null, null);
        $this->assertArrayNotHasKey('external_id', $d);
        $this->assertArrayNotHasKey('country', $d);
        $this->assertSame('UA', $d['client_user_agent']);
    }
}
