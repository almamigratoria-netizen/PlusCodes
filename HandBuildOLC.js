//
// OLC.js
// Licensed under the MIT License
//
// Super simplified (no range checking, bounds checking, error checking)
// version of Open Location Code done as ESM.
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
//  {
//     lat: {the latitude}
//     lon: {the longitude}
//     ref: {returns what you provided}
//     ref_lat: {latitude of the ref}
//     ref_lon: {longitude of the ref}
//  }
//
//
// Note that this lib does __NO__ sanity checking.  That's up to you.
// This code will also freak out if you provide high precision codes
// (more than 2 characters past the plus sign).
// If you're trying to get short codes for locations in Paris, Iowa but
// you only provide "Paris" as your ref, that's on you, neighbor.

const OLC = (function() {
    const alphabet20 = '23456789CFGHJMPQRVWX';

    function base20(n) {
        let s = ""
        while(n > 0) {
            s = s + alphabet20[(n%20)];
            n = Math.floor(n/20);
        }
        return s.split('').reverse().join('');
    };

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
            const ll = await geocode(ref);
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
        if (ref) {
            const point = await geocode(ref);
            refcode = encode(point[0], point[1]);
            if (code.len < 11) {
                // prepend some chars from refcode into "code"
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
        lat = (lat / 8000) - 90;
        lon = (lon / 8000) - 180;
        return ([lat, lon]);
    };

    const OLC = {
        encode: encode,
        decode: decode,
    };
    return OLC;
})();

export default OLC;
