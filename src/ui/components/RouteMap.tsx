import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { Plan, Point, SightseeingSpot } from '../../core/models.js';
import { shopPoint } from '../../core/geo.js';

type Props = {
  plan: Plan | null;
  originPoint?: Point | null;
  spots?: SightseeingSpot[];
  height?: number;
};

export function RouteMap({ plan, originPoint, spots = [], height }: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      center: [36.2, 138.2],
      zoom: 5,
      scrollWheelZoom: false,
    });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18,
    }).addTo(map);
    mapRef.current = map;
    layerRef.current = L.layerGroup().addTo(map);

    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerRef.current;
    if (!map || !group) return;
    group.clearLayers();

    const bounds: Point[] = [];
    if (originPoint) {
      bounds.push(originPoint);
      L.circleMarker(originPoint, {
        radius: 6,
        color: '#171a18',
        fillColor: '#ffffff',
        fillOpacity: 1,
        weight: 2,
      })
        .bindTooltip('出発地点', { direction: 'top' })
        .addTo(group);
    }

    if (plan) {
      plan.legs.forEach((leg, idx) => {
        const a = shopPoint(leg.from);
        const b = shopPoint(leg.to);
        if (!a || !b) return;
        bounds.push(a, b);

        const isRental = leg.mode === 'rental';
        const isTransit = leg.mode === 'transit';
        const color = isRental ? '#115441' : isTransit ? '#1d4e89' : '#8a4b08';
        const dashArray = isRental ? undefined : isTransit ? '8 6' : '3 5';

        const pts: Point[] = leg.road?.geometry && leg.road.geometry.length > 1 ? leg.road.geometry : [a, b];
        L.polyline(pts, {
          color,
          weight: isRental ? 3.5 : 2.5,
          opacity: 0.9,
          dashArray,
        })
          .bindTooltip(
            `${idx + 1}. ${leg.listing ? leg.listing.label : leg.mode === 'transit' ? '公共交通' : '店舗間移動'}: ${leg.from.name} → ${leg.to.name}`,
          )
          .addTo(group);

        L.circleMarker(a, {
          radius: 6,
          color,
          fillColor: '#ffffff',
          fillOpacity: 1,
          weight: 2.5,
        })
          .bindTooltip(`出発: ${leg.from.name}`)
          .addTo(group);

        L.circleMarker(b, {
          radius: 6,
          color,
          fillColor: color,
          fillOpacity: 0.95,
          weight: 2,
        })
          .bindTooltip(`到着: ${leg.to.name}`)
          .addTo(group);
      });
    }

    for (const spot of spots) {
      bounds.push(spot.point);
      L.circleMarker(spot.point, {
        radius: 5,
        color: '#8a4b08',
        fillColor: '#fdf3e3',
        fillOpacity: 1,
        weight: 2,
      })
        .bindTooltip(`観光: ${spot.name}`)
        .addTo(group);
    }

    if (bounds.length >= 2) {
      map.fitBounds(L.latLngBounds(bounds), { padding: [28, 28], maxZoom: 11 });
    } else if (bounds.length === 1) {
      map.setView(bounds[0]!, 9);
    }
    const timer = window.setTimeout(() => {
      if (mapRef.current === map) {
        map.invalidateSize();
      }
    }, 120);
    return () => window.clearTimeout(timer);
  }, [plan, originPoint, spots]);

  const hasEstimatedOnly = plan ? plan.legs.every(l => l.road?.source !== 'osrm') : true;

  return (
    <div className="map-sticky">
      <div
        ref={containerRef}
        className="map-box"
        style={height ? { height } : undefined}
        aria-label="旅行経路の地図"
      />
      <div className="map-caption">
        <div className="map-legend">
          <span className="map-legend__item">
            <span className="legend-line" style={{ background: '#115441' }} />
            片道レンタカー
          </span>
          <span className="map-legend__item">
            <span className="legend-line" style={{ borderTop: '2px dashed #1d4e89' }} />
            公共交通目安
          </span>
          <span className="map-legend__item">
            <span className="legend-line" style={{ borderTop: '2px dotted #8a4b08' }} />
            店舗間移動
          </span>
        </div>
        <span>
          {hasEstimatedOnly
            ? '※区間線は店舗位置を結ぶ概算表示です（実道路形状ではありません）'
            : '※道路経路表示'}
        </span>
      </div>
    </div>
  );
}
