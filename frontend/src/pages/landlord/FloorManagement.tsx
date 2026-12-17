import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, ErrorNote, Loading } from '../../components/ui';
import { api } from '../../lib/api';
import { inr } from '../../lib/format';

type Room = { id: string; label: string; rent: number; room_type?: string; status: string; floor?: number; booking_status?: string; booking_guest?: string; booking_move_in?: string };
type Floor = { id: string; property_id: string; property: string; name: string; floor_number: number; room_count: number; rooms: Room[] };
type Property = { id: string; name: string };
type UnassignedRoom = Room & { property_id: string; property: string };
type FloorData = { properties: Property[]; floors: Floor[]; unassignedRooms: UnassignedRoom[] };

function roomStatus(room: Room) {
  return room.booking_status === 'approved' ? 'Booked' : room.booking_status === 'pending' ? 'Request pending' : room.status;
}

function formatDate(date?: string) {
  return date ? new Date(date).toLocaleDateString('en-IN') : '';
}

export default function FloorManagement() {
  const [data, setData] = useState<FloorData | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [floorForm, setFloorForm] = useState({ propertyId: '', floorNumber: '', name: '' });
  const [roomForms, setRoomForms] = useState<Record<string, { label: string; rent: string; roomType: string }>>({});
  const [editingRoom, setEditingRoom] = useState<Room | null>(null);
  const [editingForm, setEditingForm] = useState({ label: '', rent: '', roomType: '' });

  const load = useCallback(async () => {
    setError('');
    try {
      const result = await api<FloorData>('/landlord/floor-management');
      setData(result);
      setFloorForm((current) => ({ ...current, propertyId: current.propertyId || result.properties[0]?.id || '' }));
    } catch (e: any) { setError(e.message); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const addFloor = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    try {
      await api('/landlord/floors', { body: { propertyId: floorForm.propertyId, floorNumber: Number(floorForm.floorNumber), name: floorForm.name } });
      setFloorForm((current) => ({ ...current, floorNumber: '', name: '' }));
      setNotice('Floor added.'); await load();
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };

  const addRoom = async (event: FormEvent, floor: Floor) => {
    event.preventDefault(); const values = roomForms[floor.id] ?? { label: '', rent: '', roomType: '' };
    setBusy(true); setError(''); setNotice('');
    try {
      await api(`/landlord/floors/${floor.id}/rooms`, { body: { label: values.label, rent: Number(values.rent), roomType: values.roomType } });
      setRoomForms({ ...roomForms, [floor.id]: { label: '', rent: '', roomType: '' } });
      setNotice(`Room added to ${floor.name}.`); await load();
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };

  const saveRoom = async (event: FormEvent) => {
    event.preventDefault(); if (!editingRoom) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await api(`/landlord/rooms/${editingRoom.id}`, { method: 'PATCH', body: { ...editingForm, rent: Number(editingForm.rent) } });
      setEditingRoom(null); setNotice('Room details updated.'); await load();
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };

  const assignRoom = async (roomId: string, floorId: string) => {
    setBusy(true); setError(''); setNotice('');
    try { await api(`/landlord/rooms/${roomId}/floor`, { method: 'PATCH', body: { floorId } }); setNotice('Room assigned to floor.'); await load(); }
    catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };

  if (!data) return error ? <section className="card"><ErrorNote message={error} /><button type="button" className="btn-primary mt-4" onClick={load}>Try again</button></section> : <Loading />;
  const roomCount = data.floors.reduce((total, floor) => total + floor.rooms.length, 0) + data.unassignedRooms.length;
  const bookedCount = data.floors.reduce((total, floor) => total + floor.rooms.filter((room) => room.booking_status === 'approved').length, 0);

  return (
    <div className="space-y-5">
      <section className="card !bg-gradient-to-br !from-forest-950 !via-forest-800 !to-brand !p-6 text-white shadow-xl sm:!p-8">
        <div className="grid gap-6 lg:grid-cols-[1fr_auto] lg:items-end">
          <div><p className="mb-2 text-xs font-extrabold uppercase tracking-[.24em] text-emerald-200">Property layout</p><h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Floor Management</h1><p className="mt-2 max-w-2xl text-sm text-white/75">Manage floors, room details, and room-wise monthly rent.</p></div>
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            {[['Floors', data.floors.length], ['Rooms', roomCount], ['Booked', bookedCount]].map(([label, value]) => <div key={label} className="min-w-20 rounded-2xl border border-white/20 bg-white/10 px-3 py-3 text-center sm:min-w-24 sm:px-4"><p className="text-2xl font-extrabold">{value}</p><p className="text-[10px] font-bold uppercase tracking-wider text-white/65 sm:text-xs">{label}</p></div>)}
          </div>
        </div>
      </section>

      {error && <div className="rounded-2xl border border-red-200 bg-red-50 p-3"><ErrorNote message={error} /></div>}
      {notice && <p className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-semibold text-emerald-800" role="status">{notice}</p>}

      {data.properties.length === 0 ? <section className="card text-center"><h2 className="text-xl font-extrabold">Start with a property</h2><p className="mt-1 text-sm text-ink-soft">Add a property before creating its floors and rooms.</p><Link className="btn-primary mt-4" to="/landlord/property-profile">＋ Add property</Link></section> : <form id="floor-form" onSubmit={addFloor} className="card grid gap-4 sm:grid-cols-2 xl:grid-cols-[1.2fr_.8fr_1fr_auto] xl:items-end">
        <div className="sm:col-span-2 xl:col-span-4"><p className="text-xs font-extrabold uppercase tracking-[.18em] text-brand">Property setup</p><h2 className="mt-1 text-xl font-extrabold">Add a floor</h2><p className="text-sm text-ink-soft">Choose a property and enter a floor number and name.</p></div>
        <label className="text-sm font-semibold">Property<select className="input mt-1" required value={floorForm.propertyId} onChange={(e) => setFloorForm({ ...floorForm, propertyId: e.target.value })}>{data.properties.map((property) => <option key={property.id} value={property.id}>{property.name}</option>)}</select></label>
        <label className="text-sm font-semibold">Floor number<input className="input mt-1" type="number" min="-10" max="200" required value={floorForm.floorNumber} onChange={(e) => setFloorForm({ ...floorForm, floorNumber: e.target.value, name: e.target.value === '0' ? 'Ground Floor' : e.target.value ? `Floor ${e.target.value}` : '' })} placeholder="0 = Ground floor" /></label>
        <label className="text-sm font-semibold">Floor name<input className="input mt-1" required maxLength={60} value={floorForm.name} onChange={(e) => setFloorForm({ ...floorForm, name: e.target.value })} placeholder="Ground Floor" /></label>
        <button className="btn-primary min-h-11 w-full xl:w-auto" disabled={busy}>{busy ? 'Saving…' : '＋ Add Floor'}</button>
      </form>}

      {data.floors.map((floor) => {
        const form = roomForms[floor.id] ?? { label: '', rent: '', roomType: '' };
        return <section key={floor.id} className="card !p-4 sm:!p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div><p className="text-xs font-bold uppercase tracking-wider text-ink-soft">{floor.property} · Floor {floor.floor_number}</p><h2 className="text-xl font-extrabold">{floor.name}</h2></div>
            <span className="rounded-full bg-brand-100 px-3 py-1.5 text-xs font-bold text-brand">{floor.room_count} {floor.room_count === 1 ? 'room' : 'rooms'}</span>
          </div>
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full min-w-[760px] divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-bold uppercase tracking-wide text-ink-soft"><tr><th className="px-4 py-3">Room number</th><th className="px-4 py-3">Room type</th><th className="px-4 py-3">Monthly rent</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Booking</th><th className="px-4 py-3">Action</th></tr></thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {floor.rooms.length ? floor.rooms.map((room) => <tr key={room.id} className="align-middle">
                  {editingRoom?.id === room.id ? <>
                    <td className="px-4 py-3"><label className="sr-only" htmlFor={`room-label-${room.id}`}>Room number</label><input id={`room-label-${room.id}`} form={`room-edit-${room.id}`} className="input !mt-0 min-w-32" required value={editingForm.label} onChange={(e) => setEditingForm({ ...editingForm, label: e.target.value })} /></td>
                    <td className="px-4 py-3"><label className="sr-only" htmlFor={`room-type-${room.id}`}>Room type</label><input id={`room-type-${room.id}`} form={`room-edit-${room.id}`} className="input !mt-0 min-w-28" value={editingForm.roomType} onChange={(e) => setEditingForm({ ...editingForm, roomType: e.target.value })} placeholder="Single / Double" /></td>
                    <td className="px-4 py-3"><label className="sr-only" htmlFor={`room-rent-${room.id}`}>Monthly rent</label><input id={`room-rent-${room.id}`} form={`room-edit-${room.id}`} className="input !mt-0 min-w-28" type="number" min="1" required value={editingForm.rent} onChange={(e) => setEditingForm({ ...editingForm, rent: e.target.value })} /></td>
                    <td className="px-4 py-3"><Badge value={roomStatus(room)} /></td>
                    <td className="px-4 py-3 text-xs text-ink-soft">{room.booking_guest ? <>{room.booking_guest}{room.booking_move_in ? ` · ${formatDate(room.booking_move_in)}` : ''}</> : '—'}</td>
                    <td className="px-4 py-3"><form id={`room-edit-${room.id}`} onSubmit={saveRoom}><div className="flex gap-2"><button className="btn-primary !px-3 !py-2 !text-xs" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button><button type="button" className="btn-soft !px-3 !py-2 !text-xs" disabled={busy} onClick={() => setEditingRoom(null)}>Cancel</button></div></form></td>
                  </> : <>
                    <td className="px-4 py-3 font-bold">{room.label}</td><td className="px-4 py-3 text-ink-soft">{room.room_type || 'Not set'}</td><td className="whitespace-nowrap px-4 py-3 font-semibold">{inr(room.rent)}<span className="text-xs font-normal text-ink-soft"> / month</span></td><td className="px-4 py-3"><Badge value={roomStatus(room)} /></td><td className="px-4 py-3 text-xs text-ink-soft">{room.booking_guest ? <>{room.booking_guest}{room.booking_move_in ? ` · ${formatDate(room.booking_move_in)}` : ''}</> : '—'}</td><td className="px-4 py-3"><button type="button" className="btn-soft !px-3 !py-2 !text-xs" disabled={busy} onClick={() => { setEditingRoom(room); setEditingForm({ label: room.label, rent: String(room.rent), roomType: room.room_type ?? '' }); }}>Edit room</button></td>
                  </>}
                </tr>) : <tr><td colSpan={6} className="px-4 py-8 text-center text-sm text-ink-soft">No rooms on this floor yet. Add the first one below.</td></tr>}
              </tbody>
            </table>
          </div>
          <form onSubmit={(event) => addRoom(event, floor)} className="mt-4 rounded-xl bg-slate-50 p-4">
            <h3 className="mb-3 text-sm font-bold">Add room to {floor.name}</h3>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[1fr_1fr_1fr_auto] xl:items-end">
              <label className="text-xs font-semibold">Room number<input className="input mt-1" required value={form.label} onChange={(e) => setRoomForms({ ...roomForms, [floor.id]: { ...form, label: e.target.value } })} placeholder="101" /></label>
              <label className="text-xs font-semibold">Monthly rent (₹)<input className="input mt-1" type="number" min="1" required value={form.rent} onChange={(e) => setRoomForms({ ...roomForms, [floor.id]: { ...form, rent: e.target.value } })} placeholder="12000" /></label>
              <label className="text-xs font-semibold">Room type<input className="input mt-1" value={form.roomType} onChange={(e) => setRoomForms({ ...roomForms, [floor.id]: { ...form, roomType: e.target.value } })} placeholder="Single / Double" /></label>
              <button className="btn-primary min-h-10" disabled={busy}>{busy ? 'Saving…' : '＋ Add Room'}</button>
            </div>
          </form>
        </section>;
      })}

      {!!data.unassignedRooms.length && <section className="card !p-4 sm:!p-5">
        <div className="mb-4"><p className="text-xs font-extrabold uppercase tracking-[.18em] text-amber-700">Needs a floor</p><h2 className="text-xl font-extrabold">Unassigned rooms</h2><p className="text-sm text-ink-soft">Choose a floor belonging to each room’s property.</p></div>
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full min-w-[900px] divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-bold uppercase tracking-wide text-ink-soft"><tr><th className="px-4 py-3">Property</th><th className="px-4 py-3">Room number</th><th className="px-4 py-3">Room type</th><th className="px-4 py-3">Monthly rent</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Booking</th><th className="px-4 py-3">Assign floor</th></tr></thead>
            <tbody className="divide-y divide-slate-100 bg-white">{data.unassignedRooms.map((room) => {
              const propertyFloors = data.floors.filter((floor) => floor.property_id === room.property_id);
              return <tr key={room.id}>
                <td className="px-4 py-3 font-medium">{room.property}</td><td className="px-4 py-3 font-bold">{room.label}</td><td className="px-4 py-3 text-ink-soft">{room.room_type || 'Not set'}{room.floor != null ? <span className="block text-xs">Previous floor {room.floor}</span> : null}</td><td className="whitespace-nowrap px-4 py-3 font-semibold">{inr(room.rent)}<span className="text-xs font-normal text-ink-soft"> / month</span></td><td className="px-4 py-3"><Badge value={roomStatus(room)} /></td><td className="px-4 py-3 text-xs text-ink-soft">{room.booking_guest ? <>{room.booking_guest}{room.booking_move_in ? ` · ${formatDate(room.booking_move_in)}` : ''}</> : '—'}</td><td className="px-4 py-3">{propertyFloors.length ? <label><span className="sr-only">Assign {room.label} to a floor</span><select className="input !mt-0 min-w-40" defaultValue="" disabled={busy} onChange={(e) => e.target.value && assignRoom(room.id, e.target.value)}><option value="">Choose floor</option>{propertyFloors.map((floor) => <option key={floor.id} value={floor.id}>{floor.name}</option>)}</select></label> : <button type="button" className="btn-soft !px-3 !py-2 !text-xs" onClick={() => document.getElementById('floor-form')?.scrollIntoView({ behavior: 'smooth', block: 'center' })}>Add a floor first</button>}</td>
              </tr>;
            })}</tbody>
          </table>
        </div>
      </section>}
    </div>
  );
}
