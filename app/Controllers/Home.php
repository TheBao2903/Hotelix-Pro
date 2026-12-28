<?php

namespace App\Controllers;

class Home extends BaseController
{
    public function index()
    {
        if (is_file(FCPATH . 'client/index.html')) {
            return redirect()->to(base_url('client/'));
        }
        return response()->setJSON([
            'status' => true,
            'code' => 200,
            'message' => 'Hotelix-Pro API is running.',
            'data' => [
                'brand' => 'Hotelix Da Lat',
                'version' => '1.0.0',
            ],
        ]);
    }
}
