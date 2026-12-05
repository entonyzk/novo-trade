import { useEffect, useRef } from 'react';
import {
  CandlestickSeries,
  ColorType,
  createChart,
  HistogramSeries,
  LineSeries,
  type IChartApi,
  type Time,
} from 'lightweight-charts';
import type { Candle, QuantAnalysisResult } from '../shared/types';

export interface ChartOverlays {
  ema9: boolean;
  ema21: boolean;
  sma20: boolean;
  bollinger: boolean;
  vwap: boolean;
  volume: boolean;
}

export function CandlestickChart({
  candles,
  quant,
  overlays,
  height = 460,
}: {
  candles: Candle[];
  quant: QuantAnalysisResult | null;
  overlays: ChartOverlays;
  height?: number;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const chart = createChart(container, {
      width: container.clientWidth,
      height,
      layout: {
        background: { type: ColorType.Solid, color: '#0B0D11' },
        textColor: '#9CA3AF',
        fontFamily: 'JetBrains Mono, monospace',
      },
      grid: {
        vertLines: { color: 'rgba(255, 255, 255, 0.04)' },
        horzLines: { color: 'rgba(255, 255, 255, 0.04)' },
      },
      crosshair: {
        vertLine: { color: 'rgba(200, 162, 74, 0.4)' },
        horzLine: { color: 'rgba(200, 162, 74, 0.4)' },
      },
      rightPriceScale: {
        borderColor: 'rgba(255, 255, 255, 0.08)',
      },
      timeScale: {
        borderColor: 'rgba(255, 255, 255, 0.08)',
        timeVisible: true,
        secondsVisible: false,
      },
    });
    chartRef.current = chart;

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: '#16A34A',
      downColor: '#DC2626',
      borderVisible: false,
      wickUpColor: '#22C55E',
      wickDownColor: '#EF4444',
    });

    if (candles.length > 0) {
      candleSeries.setData(
        candles.map((c) => ({
          time: c.time as Time,
          open: c.open,
          high: c.high,
          low: c.low,
          close: c.close,
        })),
      );
    }

    if (overlays.volume && candles.length > 0) {
      const volSeries = chart.addSeries(HistogramSeries, {
        priceFormat: { type: 'volume' },
        priceScaleId: '',
      });
      volSeries.priceScale().applyOptions({
        scaleMargins: { top: 0.82, bottom: 0 },
      });
      volSeries.setData(
        candles.map((c) => ({
          time: c.time as Time,
          value: c.volume,
          color: c.close >= c.open ? 'rgba(22, 163, 74, 0.28)' : 'rgba(220, 38, 38, 0.28)',
        })),
      );
    }

    const addOverlayLine = (
      times: number[],
      values: (number | null)[],
      color: string,
      lineWidth: 1 | 2 = 1,
    ) => {
      const data: { time: Time; value: number }[] = [];
      for (let i = 0; i < times.length; i++) {
        const val = values[i];
        if (val !== null && Number.isFinite(val)) {
          data.push({ time: times[i] as Time, value: val });
        }
      }
      if (data.length === 0) return;
      const line = chart.addSeries(LineSeries, {
        color,
        lineWidth,
        priceLineVisible: false,
        lastValueVisible: false,
      });
      line.setData(data);
    };

    if (quant && !quant.insufficientData) {
      const { indicatorSeries } = quant;
      if (overlays.ema9) addOverlayLine(indicatorSeries.time, indicatorSeries.ema9, '#C8A24A', 2);
      if (overlays.ema21) addOverlayLine(indicatorSeries.time, indicatorSeries.ema21, '#60A5FA', 2);
      if (overlays.sma20) addOverlayLine(indicatorSeries.time, indicatorSeries.sma20, '#E5E7EB', 1);
      if (overlays.vwap) addOverlayLine(indicatorSeries.time, indicatorSeries.vwap, '#F59E0B', 2);
      if (overlays.bollinger) {
        addOverlayLine(indicatorSeries.time, indicatorSeries.bbUpper, 'rgba(156, 163, 175, 0.55)', 1);
        addOverlayLine(indicatorSeries.time, indicatorSeries.bbLower, 'rgba(156, 163, 175, 0.55)', 1);
      }
    }

    chart.timeScale().fitContent();

    const handleResize = () => {
      if (container && chartRef.current) {
        chartRef.current.applyOptions({ width: container.clientWidth });
      }
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      chart.remove();
      chartRef.current = null;
    };
  }, [candles, quant, overlays, height]);

  return (
    <div
      ref={containerRef}
      className="w-full rounded-md overflow-hidden border border-white/[0.08] bg-[#0B0D11]"
    />
  );
}
