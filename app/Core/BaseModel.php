<?php

namespace App\Core;

use CodeIgniter\Model;

abstract class BaseModel extends Model
{
    protected $useTimestamps = true;
    protected $dateFormat = 'datetime';
    protected $createdField = 'created_at';
    protected $updatedField = 'updated_at';
    protected $deletedField = 'deleted_at';

    public function forHotel(int $hotelId): static
    {
        return $this->where($this->table . '.hotel_id', $hotelId);
    }
}
