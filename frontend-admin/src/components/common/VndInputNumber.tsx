import React from 'react';
import { InputNumber } from 'antd';
import type { InputNumberProps } from 'antd';

export const VndInputNumber: React.FC<InputNumberProps<number>> = ({
  className = 'w-full',
  min = 0,
  step = 10000,
  ...rest
}) => (
  <InputNumber<number>
    min={min}
    step={step}
    className={className}
    formatter={(value) => {
      if (value === undefined || value === null || String(value) === '') return '';
      return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    }}
    parser={(value) => Number(String(value || '').replace(/[^\d]/g, '') || 0)}
    {...rest}
  />
);
