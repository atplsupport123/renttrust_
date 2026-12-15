const API_URL = 'http://YOUR_MAC_IP:4000';

export async function testBackend() {
  try {
    const response = await fetch(API_URL);

    const data = await response.text();

    console.log('Backend response:', data);

    return data;
  } catch (error) {
    console.log('Backend connection failed:', error);
    throw error;
  }
}
