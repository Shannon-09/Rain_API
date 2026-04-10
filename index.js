const express = require('express');
const axios = require('axios');
const path = require('path');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;
const OPENWEATHER_API_KEY = process.env.OPENWEATHER_API_KEY;

// Set EJS as templating engine
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Middleware
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.urlencoded({ extended: true }));

// Routes
app.get('/', (req, res) => {
    res.render('index', { result: null, error: null, location: '' });
});

app.get('/weather', async (req, res) => {
    const location = req.query.location;
    
    if (!location) {
        return res.render('index', { result: null, error: 'Please enter a location.', location: '' });
    }

    if (!OPENWEATHER_API_KEY) {
        return res.render('index', { result: null, error: 'Server configuration error: OpenWeather API key is missing.', location });
    }

    try {
        // 1. Get coordinates for the location from Geocoding API
        const geoUrl = `http://api.openweathermap.org/geo/1.0/direct?q=${encodeURIComponent(location)}&limit=1&appid=${OPENWEATHER_API_KEY}`;
        const geoResponse = await axios.get(geoUrl);
        
        if (geoResponse.data.length === 0) {
            return res.render('index', { result: null, error: 'Location not found. Please verify the city name.', location });
        }
        
        const { lat, lon, name, state, country } = geoResponse.data[0];
        const formattedLocation = [name, state, country].filter(Boolean).join(', ');

        // 2. Get weather data from One Call API 3.0
        const weatherUrl = `https://api.openweathermap.org/data/3.0/onecall?lat=${lat}&lon=${lon}&exclude=current,minutely,hourly,alerts&units=metric&appid=${OPENWEATHER_API_KEY}`;
        
        const weatherResponse = await axios.get(weatherUrl);
        
        // 3. Analyze tomorrow's forecast (index 1 in daily array represents tomorrow)
        const dailyData = weatherResponse.data.daily;
        if (!dailyData || dailyData.length < 2) {
            return res.render('index', { result: null, error: 'Forecast data for tomorrow is currently unavailable for this location.', location: formattedLocation });
        }

        const tomorrowForecast = dailyData[1];
        
        // Determine if it will rain based on weather conditions
        let willRain = false;
        const weatherConditions = tomorrowForecast.weather.map(w => w.main.toLowerCase());
        
        if (weatherConditions.includes('rain') || weatherConditions.includes('drizzle') || weatherConditions.includes('thunderstorm')) {
            willRain = true;
        }

        const date = new Date(tomorrowForecast.dt * 1000).toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
        const description = tomorrowForecast.weather[0].description;
        const tempSummary = `Day: ${Math.round(tomorrowForecast.temp.day)}°C, Night: ${Math.round(tomorrowForecast.temp.night)}°C`;
        
        const result = {
            willRain,
            formattedLocation,
            date,
            description,
            tempSummary,
            pop: Math.round(tomorrowForecast.pop * 100) // Probability of precipitation percentage
        };
        
        res.render('index', { result, error: null, location: formattedLocation });

    } catch (error) {
        console.error('API Request Error:', error.response ? error.response.data : error.message);
        let errorMsg = 'Failed to fetch weather data. Please try again later.';
        
        if (error.response && error.response.status === 401) {
            errorMsg = 'Error 401: Invalid API Key or Unauthorized. Please verify your OpenWeatherMap One Call 3.0 subscription.';
        }

        res.render('index', { result: null, error: errorMsg, location });
    }
});

app.listen(PORT, '127.0.0.1', () => {
    console.log(`Server is running on http://127.0.0.1:${PORT}`);
});
