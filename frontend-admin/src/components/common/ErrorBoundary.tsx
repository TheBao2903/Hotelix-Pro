import React from 'react';
import { Button, Result } from 'antd';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error?.message || 'Lỗi hiển thị không mong muốn.' };
  }

  componentDidCatch(error: Error) {
    this.setState({ hasError: true, message: error?.message || 'Lỗi hiển thị không mong muốn.' });
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[60vh] flex items-center justify-center p-6">
          <Result
            status="error"
            title="Đã xảy ra sự cố hiển thị"
            subTitle={this.state.message}
            extra={[
              <Button key="reload" type="primary" onClick={() => window.location.reload()}>
                Tải lại trang
              </Button>,
              <Button
                key="home"
                onClick={() => {
                  this.setState({ hasError: false, message: '' });
                  window.location.hash = '#/';
                }}
              >
                Về Tổng Quan
              </Button>,
            ]}
          />
        </div>
      );
    }
    return this.props.children;
  }
}
