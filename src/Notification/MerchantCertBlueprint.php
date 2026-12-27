<?php

namespace Hooey\GroupBuy\Notification;

use Flarum\Database\AbstractModel;
use Flarum\Notification\AlertableInterface;
use Flarum\Notification\Blueprint\BlueprintInterface;
use Flarum\User\User;

class MerchantCertBlueprint implements BlueprintInterface, AlertableInterface
{
    public function __construct(
        public User $user,
        public string $status,
        public ?string $note = null,
        public ?User $fromUser = null,
        public ?string $shopName = null,
    ) {
    }

    public function getSubject(): ?AbstractModel
    {
        return $this->user;
    }

    public function getFromUser(): ?User
    {
        return $this->fromUser;
    }

    public function getData(): mixed
    {
        return [
            'status' => $this->status,
            'note' => $this->note,
            'applicant_name' => $this->user->display_name,
            'shop_name' => $this->shopName,
        ];
    }

    public static function getType(): string
    {
        return 'merchantCert';
    }

    public static function getSubjectModel(): string
    {
        return User::class;
    }
}
