import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, MapPin } from 'lucide-react';
import { getCurrentLocation } from './location.js';

export default function LocationControl() {
  const [city, setCity] = useState(() => localStorage.getItem('fh-location') || 'Hyderabad');
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState('');
  const feedbackTimer = useRef(null);

  useEffect(() => () => window.clearTimeout(feedbackTimer.current), []);

  async function updateLocation() {
    if (loading) return;
    setLoading(true);
    setFeedback('');
    try {
      const location = await getCurrentLocation();
      setCity(location.city);
      localStorage.setItem('fh-location', location.city);
      setFeedback('Location updated');
    } catch (error) {
      setFeedback(error.message);
    } finally {
      setLoading(false);
      window.clearTimeout(feedbackTimer.current);
      feedbackTimer.current = window.setTimeout(() => setFeedback(''), 5000);
    }
  }

  return (
    <>
      <button
        className="location"
        type="button"
        onClick={updateLocation}
        disabled={loading}
        aria-label={`Update delivery location. Current location: ${city}`}
        title="Use my current location"
      >
        <MapPin size={18} />
        <div>
          <b>{loading ? 'Finding location' : 'Delivering to'}</b>
          <span>{city} <ChevronDown size={13} /></span>
        </div>
      </button>
      {feedback && <div className="location-feedback" role="status">{feedback}</div>}
    </>
  );
}
