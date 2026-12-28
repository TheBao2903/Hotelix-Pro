<?php

if (!function_exists('format_currency')) {
    function format_currency(float|int|string $amount): string
    {
        return number_format((float) $amount, 0, ',', '.') . 'đ';
    }
}

if (!function_exists('format_datetime_vn')) {
    function format_datetime_vn(?string $datetime): string
    {
        if (empty($datetime)) {
            return '';
        }
        $ts = strtotime($datetime);
        return $ts ? date('H:i d/m/Y', $ts) : '';
    }
}
