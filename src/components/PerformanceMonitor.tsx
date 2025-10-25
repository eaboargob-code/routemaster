'use client';

import React, { useState, useEffect } from 'react';
import { usePerformanceMonitoring } from '@/lib/performanceMonitoring';

interface PerformanceMonitorProps {
  showInProduction?: boolean;
  position?: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
  minimized?: boolean;
}

export const PerformanceMonitor: React.FC<PerformanceMonitorProps> = ({
  showInProduction = false,
  position = 'bottom-right',
  minimized = true,
}) => {
  const [isVisible, setIsVisible] = useState(false);
  const [isMinimized, setIsMinimized] = useState(minimized);
  const [metrics, setMetrics] = useState<any[]>([]);
  const [score, setScore] = useState(0);
  
  const {
    getMetrics,
    getPerformanceScore,
    generateReport,
  } = usePerformanceMonitoring();

  // Only show in development unless explicitly enabled for production
  const shouldShow = process.env.NODE_ENV === 'development' || showInProduction;

  useEffect(() => {
    if (!shouldShow) return;

    const interval = setInterval(() => {
      setMetrics(getMetrics());
      setScore(getPerformanceScore());
    }, 2000);

    return () => clearInterval(interval);
  }, [shouldShow, getMetrics, getPerformanceScore]);

  useEffect(() => {
    if (!shouldShow) return;

    const handleKeyPress = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && e.key === 'P') {
        setIsVisible(!isVisible);
      }
    };

    window.addEventListener('keydown', handleKeyPress);
    return () => window.removeEventListener('keydown', handleKeyPress);
  }, [shouldShow, isVisible]);

  if (!shouldShow) return null;

  const positionStyles = {
    'top-left': { top: '20px', left: '20px' },
    'top-right': { top: '20px', right: '20px' },
    'bottom-left': { bottom: '20px', left: '20px' },
    'bottom-right': { bottom: '20px', right: '20px' },
  };

  const getScoreColor = (score: number) => {
    if (score >= 90) return '#4CAF50'; // Green
    if (score >= 70) return '#FF9800'; // Orange
    return '#F44336'; // Red
  };

  const latestMetrics = metrics.slice(-10); // Show last 10 metrics

  return (
    <>
      {/* Toggle button */}
      <div
        style={{
          position: 'fixed',
          ...positionStyles[position],
          zIndex: 10000,
          backgroundColor: getScoreColor(score),
          color: 'white',
          padding: '8px 12px',
          borderRadius: '20px',
          cursor: 'pointer',
          fontSize: '12px',
          fontWeight: 'bold',
          boxShadow: '0 2px 8px rgba(0,0,0,0.2)',
          userSelect: 'none',
        }}
        onClick={() => setIsVisible(!isVisible)}
        title="Click to toggle performance monitor (Ctrl+Shift+P)"
      >
        ⚡ {score.toFixed(0)}
      </div>

      {/* Performance panel */}
      {isVisible && (
        <div
          style={{
            position: 'fixed',
            ...positionStyles[position],
            marginTop: position.includes('top') ? '40px' : undefined,
            marginBottom: position.includes('bottom') ? '40px' : undefined,
            zIndex: 9999,
            backgroundColor: 'rgba(0, 0, 0, 0.9)',
            color: 'white',
            padding: '16px',
            borderRadius: '8px',
            fontSize: '12px',
            fontFamily: 'monospace',
            maxWidth: '400px',
            maxHeight: '500px',
            overflow: 'auto',
            boxShadow: '0 4px 16px rgba(0,0,0,0.3)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
            <h3 style={{ margin: 0, fontSize: '14px' }}>Performance Monitor</h3>
            <div>
              <button
                onClick={() => setIsMinimized(!isMinimized)}
                style={{
                  background: 'none',
                  border: '1px solid #666',
                  color: 'white',
                  padding: '2px 6px',
                  borderRadius: '4px',
                  cursor: 'pointer',
                  marginRight: '8px',
                  fontSize: '10px',
                }}
              >
                {isMinimized ? '▼' : '▲'}
              </button>
              <button
                onClick={() => setIsVisible(false)}
                style={{
                  background: 'none',
                  border: '1px solid #666',
                  color: 'white',
                  padding: '2px 6px',
                  borderRadius: '4px',
                  cursor: 'pointer',
                  fontSize: '10px',
                }}
              >
                ✕
              </button>
            </div>
          </div>

          {!isMinimized && (
            <>
              <div style={{ marginBottom: '12px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Performance Score:</span>
                  <span style={{ color: getScoreColor(score), fontWeight: 'bold' }}>
                    {score.toFixed(0)}/100
                  </span>
                </div>
              </div>

              <div style={{ marginBottom: '12px' }}>
                <h4 style={{ margin: '0 0 8px 0', fontSize: '12px' }}>Core Web Vitals</h4>
                {latestMetrics.length > 0 && (
                  <div style={{ fontSize: '11px' }}>
                    {latestMetrics.slice(-1).map((metric, index) => (
                      <div key={index}>
                        {metric.lcp && <div>LCP: {metric.lcp.toFixed(0)}ms</div>}
                        {metric.inp && <div>INP: {metric.inp.toFixed(0)}ms</div>}
                        {metric.cls && <div>CLS: {metric.cls.toFixed(3)}</div>}
                        {metric.fcp && <div>FCP: {metric.fcp.toFixed(0)}ms</div>}
                        {metric.ttfb && <div>TTFB: {metric.ttfb.toFixed(0)}ms</div>}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div style={{ marginBottom: '12px' }}>
                <h4 style={{ margin: '0 0 8px 0', fontSize: '12px' }}>Recent Metrics</h4>
                <div style={{ maxHeight: '150px', overflow: 'auto', fontSize: '10px' }}>
                  {latestMetrics.map((metric, index) => (
                    <div key={index} style={{ marginBottom: '4px', padding: '4px', backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: '4px' }}>
                      <div>Route: {metric.route}</div>
                      <div>Time: {new Date(metric.timestamp).toLocaleTimeString()}</div>
                      {Object.entries(metric).map(([key, value]) => {
                        if (key === 'route' || key === 'timestamp' || key === 'userAgent') return null;
                        return (
                          <div key={key}>
                            {key}: {typeof value === 'number' ? value.toFixed(2) : value}
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>

              <div style={{ marginBottom: '12px' }}>
                <button
                  onClick={() => {
                    const report = generateReport();
                    console.log(report);
                    navigator.clipboard?.writeText(report);
                    alert('Performance report copied to clipboard and logged to console');
                  }}
                  style={{
                    background: '#2196F3',
                    border: 'none',
                    color: 'white',
                    padding: '6px 12px',
                    borderRadius: '4px',
                    cursor: 'pointer',
                    fontSize: '11px',
                    width: '100%',
                  }}
                >
                  Generate Report
                </button>
              </div>

              <div style={{ fontSize: '10px', color: '#999' }}>
                Press Ctrl+Shift+P to toggle
              </div>
            </>
          )}
        </div>
      )}
    </>
  );
};

export default PerformanceMonitor;