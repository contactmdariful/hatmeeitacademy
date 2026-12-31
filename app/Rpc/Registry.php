<?php

namespace App\Rpc;

use App\Rpc\Handlers\AccessHandlers;
use App\Rpc\Handlers\AdminHandlers;
use App\Rpc\Handlers\AuthHandlers;
use App\Rpc\Handlers\MentorAdminHandlers;
use App\Rpc\Handlers\CmsHandlers;
use App\Rpc\Handlers\FinanceHandlers;
use App\Rpc\Handlers\IntegrationHandlers;
use App\Rpc\Handlers\LearningHandlers;
use App\Rpc\Handlers\LmsHandlers;
use App\Rpc\Handlers\MembershipHandlers;
use App\Rpc\Handlers\MentorHandlers;
use App\Rpc\Handlers\PaymentsHandlers;
use App\Rpc\Handlers\PublicHandlers;
use App\Rpc\Handlers\SiteHandlers;
use App\Rpc\Handlers\StudentHandlers;
use App\Rpc\Handlers\SupportHandlers;
use App\Rpc\Handlers\CampaignHandlers;
use App\Rpc\Handlers\StudentsHandlers;
use App\Rpc\Handlers\SecurityHandlers;
use App\Rpc\Handlers\CommerceHandlers;
use App\Rpc\Handlers\BatchHandlers;
use App\Rpc\Handlers\AnalyticsHandlers;
use App\Rpc\Handlers\CertHandlers;
use App\Rpc\Handlers\DataHandlers;
use App\Rpc\Handlers\RewardsHandlers;
use App\Rpc\Handlers\ExamHandlers;
use App\Rpc\Handlers\StudyHandlers;

/** Maps RPC ids (see inventory.php) to PHP callables fn(Ctx, mixed $data): mixed. */
class Registry
{
    /** @return array<string, callable> */
    public static function handlers(): array
    {
        static $map = null;
        return $map ??= array_merge(
            AuthHandlers::routes(),
            \App\Rpc\Handlers\WhatsAppHandlers::routes(),
            \App\Rpc\Handlers\CoursePageHandlers::routes(),
            AccessHandlers::routes(),
            PublicHandlers::routes(),
            SiteHandlers::routes(),
            LmsHandlers::routes(),
            LearningHandlers::routes(),
            StudentHandlers::routes(),
            MembershipHandlers::routes(),
            StudentsHandlers::routes(),
            CmsHandlers::routes(),
            FinanceHandlers::routes(),
            MentorHandlers::routes(),
            AdminHandlers::routes(),
            SupportHandlers::routes(),
            CampaignHandlers::routes(),
            IntegrationHandlers::routes(),
            PaymentsHandlers::routes(),
            SecurityHandlers::routes(),
            CommerceHandlers::routes(),
            StudyHandlers::routes(),
            BatchHandlers::routes(),
            MentorAdminHandlers::routes(),
            ExamHandlers::routes(),
            DataHandlers::routes(),
            RewardsHandlers::routes(),
            CertHandlers::routes(),
            AnalyticsHandlers::routes(),
        );
    }

    public static function inventory(): array
    {
        static $inv = null;
        return $inv ??= require __DIR__.'/inventory.php';
    }

    /** Ids from the old project that have no PHP handler yet. */
    public static function unported(): array
    {
        return array_values(array_diff(self::inventory()['all'], array_keys(self::handlers())));
    }
}
