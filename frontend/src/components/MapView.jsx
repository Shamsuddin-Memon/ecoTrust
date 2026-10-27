import { useEffect } from 'react';
import { MapContainer, TileLayer, Marker, Popup, LayersControl, useMap, Circle } from 'react-leaflet';
import L from 'leaflet';
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';

// fix default marker assets under bundlers
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
});

// Fit the viewport to all markers when there are several sites.
function FitBounds({ markers }) {
  const map = useMap();
  useEffect(() => {
    if (markers.length > 1) {
      map.fitBounds(markers.map((m) => [m.lat, m.lng]), { padding: [30, 30], maxZoom: 14 });
    }
  }, [markers.length]);
  return null;
}

/**
 * Map of plantation GPS evidence with a **satellite imagery overlay**
 * (scope: AI Verification Engine - "Satellite imagery overlay").
 *
 * Base layers: Esri World Imagery (satellite, default) and OpenStreetMap
 * (street). Optional labels overlay. No API keys required.
 */
export default function MapView({ markers = [], height = 320, satellite = true, radiusMeters = 0 }) {
  const first = markers[0];
  const center = first ? [first.lat, first.lng] : [30.3753, 69.3451]; // Pakistan
  const zoom = first ? 15 : 5;
  return (
    <div className="map-box" style={{ height }}>
      <MapContainer center={center} zoom={zoom} style={{ height: '100%', width: '100%' }} scrollWheelZoom={false}>
        <LayersControl position="topright">
          <LayersControl.BaseLayer checked={satellite} name="🛰️ Satellite">
            <TileLayer
              attribution='Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community'
              url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
              maxZoom={19}
            />
          </LayersControl.BaseLayer>
          <LayersControl.BaseLayer checked={!satellite} name="🗺️ Street map">
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              maxZoom={19}
            />
          </LayersControl.BaseLayer>
          <LayersControl.Overlay checked name="Place labels">
            <TileLayer
              attribution="Labels &copy; Esri"
              url="https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}"
              maxZoom={19}
            />
          </LayersControl.Overlay>
        </LayersControl>
        {markers.map((m, i) => (
          <Marker key={i} position={[m.lat, m.lng]}>
            {m.label && <Popup>{m.label}</Popup>}
          </Marker>
        ))}
        {radiusMeters > 0 && markers.map((m, i) => (
          <Circle key={`c${i}`} center={[m.lat, m.lng]} radius={radiusMeters}
            pathOptions={{ color: '#22c55e', fillColor: '#22c55e', fillOpacity: 0.15, weight: 2 }} />
        ))}
        <FitBounds markers={markers} />
      </MapContainer>
    </div>
  );
}
