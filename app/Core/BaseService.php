<?php

namespace App\Core;

use CodeIgniter\Database\BaseConnection;
use Config\Database;

abstract class BaseService
{
    protected BaseConnection $db;

    public function __construct(?BaseConnection $db = null)
    {
        $this->db = $db ?? Database::connect();
    }

    protected function transaction(callable $callback)
    {
        $this->db->transBegin();

        try {
            $result = $callback($this->db);

            if ($this->db->transStatus() === false) {
                $this->db->transRollback();
                throw new \RuntimeException('Database transaction failed.');
            }

            $this->db->transCommit();
            return $result;
        } catch (\Throwable $e) {
            $this->db->transRollback();
            $this->db->resetTransStatus();
            log_message('error', '[TransactionError] ' . $e->getMessage());
            throw $e;
        }
    }
}
