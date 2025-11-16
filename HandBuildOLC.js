//
// OLC.js
// Licensed under the MIT License
//
// Super simplified (no range checking, bounds checking, error checking)
// version of Open Location Code done as ESM, built from info found in some
// dude's blog post.
//
// Eventually I want this to completely replace the module that
// uses Google's code as the backend, but we're not quite there.
//
// Examples:
// buckingham_palace = await OLC.encode((51.5013,-0.1419, "London England");
// buckingham_palace = await OLC.encode(51.5013,-0.1419);
// alexanderplatz = await OLC.decode("9F4MGCC9+CV");
// alexanderplatz = await OLC.decode("GCC9+CV", "Berlin, Germany");
// Both encode and decode are async (because you might provide a ref), so
// either "await" them or use a .then() on the returned promise.
//
// encode returns an object
// {
//     plus_code: {the full plus code}
//     short_code: {if a reference is provided, a short code}
//     ref: {returns what you provided}
//     ref_lat: {latitude of the ref}
//     ref_lon: {longitude of the ref}
//  }
//  decode provides an object:
//  (return lat/lng, not lat/lon as members so L.LatLng will be happy)
//  {
//     lat: {the latitude}
//     lng: {the longitude}
//     ref: {returns what you provided}
//     ref_lat: {latitude of the ref}
//     ref_lon: {longitude of the ref}
//  }
//
//
// Note that this lib does __NO__ sanity checking.  That's up to you.
// It will freak out on padded codes, high precision codes, malformed codes.
// But it's tiny.
// If you're trying to get short codes for locations in Paris, Iowa but
// you only provide "Paris" as your ref, that's on you, neighbor.
//
// Encodeing works fine between 70S and 70N, gets weird too close to 
// the poles.  Also gets weird within about 15 degrees of the international
// date line.  Haven't figured that out yet.

const OLC = (function() {
    const alphabet20 = '23456789CFGHJMPQRVWX';

    function base20(n) {
        let s = ""
        while(n > 0) {
            s = s + alphabet20[(n%20)];
            n = Math.floor(n/20);
        }
        while (s.len < 5) { s = '2' + s; }
        return s.split('').reverse().join('');
    };

    // Super-naive geolocater that believes the first thing it's told.
    async function geolocate(s) {
        const host = "nominatim.openstreetmap.org";
        const query = encodeURI(s);
        const URL = `https://${host}/search?q=${query}&format=json`;
        let j;
        try {
            const response = await fetch(URL);
            j = await response.json();
        } catch (e) {
            console.error("OLC geolocate error:", e.message);
            return([0,0]);
        }
        return ([j[0].lat, j[0].lon]);
    };

    // Super basic encode of lat/lon to plus code.
    // Doesn't handle padded codes or codes longer than 10
    async function encode(lat, lon, ref=undefined) {
        lat = Math.floor((Number(lat) + 90) * 8000);
        const lat_string = base20(lat);
        lon = Math.floor((Number(lon) + 180) * 8000);
        const lon_string = base20(lon);
        let s = "";
        for (let i = 0 ; i < lat_string.length ; i++) {
            s = s + lat_string[i];
            s = s + lon_string[i];
            if (s.length == 8) { s = s + "+"; }
        }

        // Handle the (possible) reference
        let ref_lat = undefined;
        let ref_lon = undefined;
        let short_code = undefined;

        if (ref) {
            // geocode the encoding seems like a long way to go, but works.
            const ll = await geolocate(ref);
            ref_lat = ll[0];
            ref_lon = ll[1];
            const ref_code = await encode(ref_lat, ref_lon);
            // May not be as short as possible, but that's OK.
            const first_four = ref_code.plus_code.slice(0,3);
            if (s.startsWith(first_four)) {
                short_code = s.slice(4);
            }
        }
        const reply = {
            plus_code: s,
            short_code: short_code,
            ref: ref,
            ref_lat: ref_lat,
            ref_lon: ref_lon,
        }
        return reply;
    };

    async function decode(code, ref=undefined) {
        let refcode = "";
        let point = [undefined, undefined];
        if (ref) {
            point = await geolocate(ref);
            refcode = encode(point[0], point[1]);
            if (code.len < 11) {
                const pre = refcode.slice(11 - code.len);
                code = pre + code;
            }
        }
        let lat = 0, lon = 0;
        for (let i = 0, j=code.length ; i < j ; i++) {
            let c = code[i];
            if (c == "+") { continue; }
            lat = (lat * 20) + alphabet20.indexOf(c);
            lon = (lon * 20) + alphabet20.indexOf(code[i+1]);
            i++;
        
        }
        // compensate to get closer to center of bounding box
        lat -= 0.5;
        lon += 0.5;
        // convert to real lat/lon
        lat = (lat / 8000) - 90;
        lon = (lon / 8000) - 180;

        // More or less... may not match google exactly.
        // But close enough that you probably won't visually spot
        // the difference on a leaflet map.
        return {
            lat: lat,
            lng: lon,
            ref: ref,
            ref_lat: point[0],
            ref_lon: point[1],
        }
    };

    const OLC = {
        encode: encode,
        decode: decode,
    };
    return OLC;
})();

export default OLC;
