DayFit is a full stack web application which allows users to find out what to wear thoughout the day
This Manual is meant for future devlopers wishing to maintain, upgrade, or fix DayFit and the code

DayFit is composed of three main layers
Frontend: Holds the html, css, and front end JavaScrpit files responsible for user interaction

Backend: Uses Vercel serverless functions to run files located in the API folder. handle
data retrieval, processing, and data base interactions

External Services: Weatherstack API

DayFit structure

api
    dayfit.js         
    locations.js     
docs
    developer-manual.md
js
    dayfit.js 
html
    index.html
    about.html
    ProjectDeliverable.html
css
    style.css
README

Instalation and Setup: 
  Prerequisites
  
Git
A Vercel account
Weatherstack API credentials
Supabase project credentials

  Clone 
git clone <https://github.com/CMcHugh1126/INST377ProjectDeliverable>
cd dayfit

Backend Configuration

The backend requires a Weatherstack API key to obtain the weather information

Running the Application

Because the backend is implemented using Vercel serverless functions,
full application functionality cannot be replicated by simply opening
HTML files locally.

For local testing:
Open index.html in a browser to review layout and styling
JavaScript logic can be inspected using browser developer tools

Deployment:

DayFit is run through vercel and requires you to push the changes to github

API Reference:

   get /api/dayfit
retrieves weather data from Weatherstack through a 5 digit zip code or town/city name

   get /api/locations
returns the most recent queries

  post /api/locations
stores a new location query

Testing

DayFit does not have a built in test function
Manual testing includes: entering zip code, verify the weather is accurate, confirm /api/dayfit returns valid JSON

Bugs:

Sometimes the chart will not render properly

Future Roadmap:

DayFit can be expanded to include users tollerance or even multiple zip codes in a single search. 






