import { createClientFromRequest } from 'npm:@base44/sdk@0.8.4';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    
    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { title, description, startDateTime, endDateTime, attendees } = await req.json();

    if (!title || !startDateTime || !endDateTime) {
      return Response.json({ error: 'Missing required fields' }, { status: 400 });
    }

    // Get Google Calendar access token
    const accessToken = await base44.asServiceRole.connectors.getAccessToken("googlecalendar");

    // Create calendar event with Google Meet
    const event = {
      summary: title,
      description: description || '',
      start: {
        dateTime: startDateTime,
        timeZone: 'UTC'
      },
      end: {
        dateTime: endDateTime,
        timeZone: 'UTC'
      },
      attendees: (attendees || []).map(email => ({ email })),
      conferenceData: {
        createRequest: {
          requestId: `meet-${Date.now()}`,
          conferenceSolutionKey: { type: 'hangoutsMeet' }
        }
      }
    };

    const response = await fetch(
      'https://www.googleapis.com/calendar/v3/calendars/primary/events?conferenceDataVersion=1',
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(event)
      }
    );

    if (!response.ok) {
      const errorData = await response.text();
      console.error('Google Calendar API error:', errorData);
      return Response.json({ error: 'Failed to create Google Meet' }, { status: 500 });
    }

    const calendarEvent = await response.json();

    return Response.json({
      success: true,
      meetLink: calendarEvent.hangoutLink,
      calendarEventId: calendarEvent.id,
      calendarEventLink: calendarEvent.htmlLink
    });

  } catch (error) {
    console.error('Error creating Google Meet:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});