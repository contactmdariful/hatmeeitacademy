<?php

namespace Tests\Feature;

use App\Rpc\Handlers\CoursePageHandlers;
use App\Rpc\RpcException;
use Tests\TestCase;

class CoursePageDesignTest extends TestCase
{
    public function test_design_is_cleaned_to_known_fields(): void
    {
        $out = CoursePageHandlers::clean(['enabled' => 1, 'evil' => 'x', 'hero' => ['headline' => ' Hi '], 'sections' => [
            ['id' => 'a1', 'type' => 'text', 'title' => 'T', 'image' => 'javascript:alert(1)', 'junk' => true],
            ['id' => 'a2', 'type' => 'cards', 'image' => '/media/uploads/a.png', 'items' => [['title' => 'One']]],
        ]]);
        $this->assertTrue($out['enabled']);
        $this->assertArrayNotHasKey('evil', $out);
        $this->assertSame('Hi', $out['hero']['headline']);
        $this->assertSame('', $out['sections'][0]['image']);
        $this->assertArrayNotHasKey('junk', $out['sections'][0]);
        $this->assertSame('/media/uploads/a.png', $out['sections'][1]['image']);
        $this->assertSame('One', $out['sections'][1]['items'][0]['title']);
    }

    public function test_unknown_section_types_are_rejected(): void
    {
        $this->expectException(RpcException::class);
        CoursePageHandlers::clean(['sections' => [['type' => 'script']]]);
    }
}
