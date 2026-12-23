import { useEffect, useRef, useState } from 'react';
import { MapContainer, TileLayer, CircleMarker, Popup } from 'react-leaflet';
import { io, Socket } from 'socket.io-client';
import 'leaflet/dist/leaflet.css';
import { API } from '../lib/api';
import { useAuth } from '../context/AuthContext';

const ROUTE = [
  { lat: 0.3476, lng: 32.5825 },
  { lat: 0.3401, lng: 32.579 },
  { lat: 0.332, lng: 32.5755 },
  { lat: 0.325, lng: 32.57 },
  { lat: 0.3155, lng: 32.565 },
];

type OrderPos = { id: string; currentLat: number | null; currentLng: number | null };

export default function LiveMap({ order, onClose }: { order: OrderPos; onClose: () => void }) {
  const { token, user } = useAuth();
  const [pos, setPos] = useState(
    order.currentLat && order.currentLng ? { lat: order.currentLat, lng: order.currentLng } : ROUTE[0],
  );
  const [pings, setPings] = useState(0);
  const socketRef = useRef<Socket | null>(null);
  const stepRef = useRef(0);

  useEffect(() => {
    if (!token) return;
    const socket = io(API, { auth: { token }, transports: ['websocket'] });
    socketRef.current = socket;
    socket.on('authenticated', () => socket.emit('join_order', { orderId: order.id }));
    socket.on('location_update', (l: { lat: number; lng: number }) => setPos({ lat: l.lat, lng: l.lng }));
    return () => { socket.close(); };
  }, [order.id, token]);

  function sendPing() {
    const point = ROUTE[stepRef.current % ROUTE.length];
    stepRef.current += 1;
    socketRef.current?.emit('update_location', { orderId: order.id, ...point });
    setPings((p) => p + 1);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-forest-950/60 p-4 backdrop-blur-sm">
      <div className="w-full max-w-2xl overflow-hidden rounded-2xl bg-surface shadow-2xl">
        <div className="flex items-center justify-between bg-forest-900 p-3 text-white">
          <p className="font-display font-extrabold">🗺️ Live delivery map · {pings} GPS ping{pings === 1 ? '' : 's'}</p>
          <button onClick={onClose} className="rounded-full bg-forest-700 px-3 py-1 font-bold">✕</button>
        </div>
        <MapContainer center={[pos.lat, pos.lng]} zoom={13} style={{ height: '420px', width: '100%' }}>
          <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" attribution="© OpenStreetMap contributors" />
          <CircleMarker center={[pos.lat, pos.lng]} radius={10} pathOptions={{ color: '#0a6640', fillColor: '#22c55e', fillOpacity: 0.9 }}>
            <Popup>🏍️ Boda with your harvest</Popup>
          </CircleMarker>
        </MapContainer>
        {user?.role === 'driver' && (
          <div className="bg-paper p-3">
            <button onClick={sendPing} className="w-full rounded-xl bg-clay-700 py-3 font-display font-extrabold uppercase tracking-wider text-white shadow-[0_3px_0_#03170d]">
              📡 Send GPS ping (simulate riding)
            </button>
          </div>
        )}
      </div>
    </div>
  );
}