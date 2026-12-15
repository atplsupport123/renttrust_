import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, ErrorNote, Loading } from '../../components/ui';
import { api } from '../../lib/api';
import { inr } from '../../lib/format';

type Room = { id: string; label: string; rent: number; room_type?: string; status: string; floor?: number; booking_status?: string; booking_guest?: string; booking_move_in?: string };
type Floor = { id: string; property_id: string; property: string; name: string; floor_number: number; room_count: number; rooms: Room[] };
type Property = { id: string; name: string };
type FloorData = { properties: Property[]; floors: Floor[]; unassignedRooms: (Room & { property_id: string; property: string })[] };

export default function FloorManagement() {
  const [data, setData] = useState<FloorData | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [floorForm, setFloorForm] = useState({ propertyId: '', floorNumber: '', name: '' });
  const [roomForms, setRoomForms] = useState<Record<string, { label: string; rent: string; roomType: string }>>({});
  const [editingRoom, setEditingRoom] = useState<Room | null>(null);
  const [viewingUnassignedRoom, setViewingUnassignedRoom] = useState<(Room & { property_id: string; property: string }) | null>(null);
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

  if (!data) return error ? <section className="floor-glass-card"><ErrorNote message={error} /><button type="button" className="btn-primary mt-4" onClick={load}>Try again</button></section> : <Loading />;
  const roomCount = data.floors.reduce((total, floor) => total + floor.rooms.length, 0) + data.unassignedRooms.length;
  const bookedCount = data.floors.reduce((total, floor) => total + floor.rooms.filter((room) => room.booking_status === 'approved').length, 0);

  return (
    <div className="relative isolate space-y-6 overflow-hidden rounded-[2rem] bg-gradient-to-br from-[#e7f1ef] via-[#f4f6f5] to-[#eaf0fb] p-3 sm:p-5">
      <div aria-hidden="true" className="pointer-events-none absolute -left-20 top-10 -z-10 h-64 w-64 rounded-full bg-emerald-300/40 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -right-16 top-72 -z-10 h-72 w-72 rounded-full bg-indigo-300/30 blur-3xl" />

      <section className="relative overflow-hidden rounded-[1.75rem] border border-white/30 bg-gradient-to-br from-forest-950 via-forest-800 to-brand p-6 text-white shadow-2xl sm:p-8">
        <div aria-hidden="true" className="absolute -right-8 -top-16 h-56 w-56 rounded-full border-[28px] border-white/10" />
        <div aria-hidden="true" className="absolute bottom-[-5rem] right-36 h-48 w-48 rounded-full bg-emerald-300/20 blur-2xl" />
        <div className="relative grid gap-6 lg:grid-cols-[1fr_auto] lg:items-end">
          <div><p className="mb-2 text-xs font-extrabold uppercase tracking-[.24em] text-emerald-200">Property layout</p><h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Floor Management</h1><p className="mt-2 max-w-2xl text-sm text-white/75">Build your property floor by floor. Set a separate monthly rent for every room.</p></div>
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            {[['Floors', data.floors.length], ['Rooms', roomCount], ['Booked', bookedCount]].map(([label, value]) => <div key={label} className="min-w-20 rounded-2xl border border-white/20 bg-white/10 px-3 py-3 text-center shadow-lg backdrop-blur-xl sm:min-w-24 sm:px-4"><p className="text-2xl font-extrabold">{value}</p><p className="text-[10px] font-bold uppercase tracking-wider text-white/65 sm:text-xs">{label}</p></div>)}
          </div>
        </div>
      </section>

      {error && <div className="rounded-2xl border border-red-200/70 bg-red-50/80 p-3 backdrop-blur-xl"><ErrorNote message={error} /></div>}
      {notice && <p className="rounded-2xl border border-emerald-200/70 bg-emerald-50/80 p-3 text-sm font-semibold text-emerald-800 shadow-lg backdrop-blur-xl" role="status">✓ {notice}</p>}

      {data.properties.length === 0 ? <section className="floor-glass-card text-center"><span className="mx-auto mb-3 grid h-14 w-14 place-items-center rounded-2xl bg-brand-100 text-2xl">⌂</span><h2 className="text-xl font-extrabold">Start with a property</h2><p className="mt-1 text-sm text-ink-soft">Add a property before creating its floors and rooms.</p><Link className="btn-primary mt-4" to="/landlord/property-profile">＋ Add property</Link></section> : <form id="floor-form" onSubmit={addFloor} className="floor-glass-card grid gap-4 sm:grid-cols-2 xl:grid-cols-[1.2fr_.8fr_1fr_auto] xl:items-end">
        <div className="sm:col-span-2 xl:col-span-4"><p className="text-xs font-extrabold uppercase tracking-[.18em] text-brand">Step 1</p><h2 className="mt-1 text-xl font-extrabold">Add a floor</h2><p className="text-sm text-ink-soft">Choose a property and give the floor a number and display name.</p></div>
        <label className="text-sm font-semibold">Property<select className="input mt-1 !bg-white/75" required value={floorForm.propertyId} onChange={(e) => setFloorForm({ ...floorForm, propertyId: e.target.value })}>{data.properties.map((property) => <option key={property.id} value={property.id}>{property.name}</option>)}</select></label>
        <label className="text-sm font-semibold">Floor number<input className="input mt-1 !bg-white/75" type="number" min="-10" max="200" required value={floorForm.floorNumber} onChange={(e) => setFloorForm({ ...floorForm, floorNumber: e.target.value, name: e.target.value === '0' ? 'Ground Floor' : e.target.value ? `Floor ${e.target.value}` : '' })} placeholder="0 = Ground floor" /></label>
        <label className="text-sm font-semibold">Floor name<input className="input mt-1 !bg-white/75" required maxLength={60} value={floorForm.name} onChange={(e) => setFloorForm({ ...floorForm, name: e.target.value })} placeholder="Ground Floor" /></label>
        <button className="btn-primary min-h-11 w-full shadow-lg transition hover:-translate-y-0.5 active:translate-y-0 xl:w-auto" disabled={busy}>{busy ? 'Saving…' : '＋ Add Floor'}</button>
      </form>}

      <div className="space-y-5">{data.floors.map((floor, floorIndex) => {
        const form = roomForms[floor.id] ?? { label: '', rent: '', roomType: '' };
        return <section key={floor.id} className="floor-glass-card">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3"><span className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-brand to-forest-800 text-xl font-extrabold text-white shadow-lg">{String(floor.floor_number).padStart(2, '0')}</span><div><p className="text-xs font-bold uppercase tracking-wider text-ink-soft">{floor.property}</p><h2 className="text-xl font-extrabold">{floor.name}</h2></div></div>
            <span className="rounded-full border border-white/80 bg-white/70 px-4 py-2 text-xs font-bold text-brand shadow-md backdrop-blur-xl">{floor.room_count} {floor.room_count === 1 ? 'room' : 'rooms'}</span>
          </div>
          {floor.rooms.length ? <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{floor.rooms.map((room, roomIndex) => <article key={room.id} className="floor-room-card">
            {editingRoom?.id === room.id ? <form onSubmit={saveRoom} className="space-y-3">
              <div><p className="text-[10px] font-extrabold uppercase tracking-[.18em] text-brand">Edit room</p><h3 className="font-bold">Update details and rent</h3></div>
              <label className="block text-xs font-semibold">Room name<input className="input mt-1 !bg-white/80" required value={editingForm.label} onChange={(e) => setEditingForm({ ...editingForm, label: e.target.value })} /></label>
              <label className="block text-xs font-semibold">Monthly rent (₹)<input className="input mt-1 !bg-white/80" type="number" min="1" required value={editingForm.rent} onChange={(e) => setEditingForm({ ...editingForm, rent: e.target.value })} /></label>
              <label className="block text-xs font-semibold">Room type<input className="input mt-1 !bg-white/80" value={editingForm.roomType} onChange={(e) => setEditingForm({ ...editingForm, roomType: e.target.value })} placeholder="Single / Double" /></label>
              <div className="flex gap-2"><button className="btn-primary shadow-md transition hover:-translate-y-0.5" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button><button type="button" className="btn-soft transition hover:-translate-y-0.5" disabled={busy} onClick={() => setEditingRoom(null)}>Cancel</button></div>
            </form> : <>
              <div className="mb-4 flex items-start justify-between gap-3"><div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-100 text-lg">🛏</span><div><p className="text-[10px] font-bold uppercase tracking-wider text-ink-soft">Room {String(roomIndex + 1).padStart(2, '0')}</p><h3 className="font-extrabold">{room.label}</h3></div></div><Badge value={room.booking_status === 'approved' ? 'Booked' : room.booking_status === 'pending' ? 'Request pending' : room.status} /></div>
              <div className="rounded-2xl bg-gradient-to-br from-white/90 to-brand-100/65 p-4 shadow-inner"><p className="text-xs font-semibold text-ink-soft">Monthly rent</p><p className="text-2xl font-extrabold tracking-tight">{inr(room.rent)}<span className="ml-1 text-xs font-medium text-ink-soft">/ month</span></p></div>
              <div className="mt-3 flex min-h-9 items-center justify-between gap-2"><p className="text-xs text-ink-soft">{room.room_type || 'Room type not set'}</p><button type="button" className="btn-soft !px-3 !py-2 !text-xs transition hover:-translate-y-0.5" disabled={busy} onClick={() => { setEditingRoom(room); setEditingForm({ label: room.label, rent: String(room.rent), roomType: room.room_type ?? '' }); }}>Edit room & rent</button></div>
              {room.booking_guest && <p className="mt-2 rounded-xl bg-amber-50/90 px-3 py-2 text-xs font-medium text-amber-900">{room.booking_guest}{room.booking_move_in ? ` · Move-in ${new Date(room.booking_move_in).toLocaleDateString('en-IN')}` : ''}</p>}
            </>}
          </article>)}</div> : <div className="mb-5 rounded-2xl border border-dashed border-brand/25 bg-white/35 p-5 text-center text-sm text-ink-soft backdrop-blur-xl">No rooms on this floor yet. Add the first one below.</div>}
          <form onSubmit={(event) => addRoom(event, floor)} className="rounded-2xl border border-white/80 bg-white/45 p-4 shadow-inner backdrop-blur-xl">
            <div className="mb-3 flex items-center gap-2"><span className="grid h-7 w-7 place-items-center rounded-lg bg-brand text-sm font-bold text-white">2</span><div><h3 className="text-sm font-bold">Add room to {floor.name}</h3><p className="text-xs text-ink-soft">Set this room’s rent independently.</p></div></div>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[1fr_1fr_1fr_auto] xl:items-end">
              <label className="text-xs font-semibold">Room name<input className="input mt-1 !bg-white/80" required value={form.label} onChange={(e) => setRoomForms({ ...roomForms, [floor.id]: { ...form, label: e.target.value } })} placeholder="Room 101" /></label>
              <label className="text-xs font-semibold">Monthly rent (₹)<input className="input mt-1 !bg-white/80" type="number" min="1" required value={form.rent} onChange={(e) => setRoomForms({ ...roomForms, [floor.id]: { ...form, rent: e.target.value } })} placeholder="12000" /></label>
              <label className="text-xs font-semibold">Room type<input className="input mt-1 !bg-white/80" value={form.roomType} onChange={(e) => setRoomForms({ ...roomForms, [floor.id]: { ...form, roomType: e.target.value } })} placeholder="Single / Double" /></label>
              <button className="btn-primary min-h-10 shadow-md transition hover:-translate-y-0.5" disabled={busy}>{busy ? 'Saving…' : '＋ Add Room'}</button>
            </div>
          </form>
        </section>;
      })}</div>

      {!!data.unassignedRooms.length && <section className="floor-glass-card"><div className="mb-5 flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-extrabold uppercase tracking-[.18em] text-amber-700">Needs a floor</p><h2 className="text-xl font-extrabold">Unassigned rooms</h2><p className="text-sm text-ink-soft">Each room has its own details and floor assignment.</p></div><span className="rounded-full bg-amber-100 px-3 py-1.5 text-xs font-bold text-amber-900">{data.unassignedRooms.length} to organize</span></div><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">{data.unassignedRooms.map((room, index) => {
        const accents = ['bg-gradient-to-br from-emerald-500 to-teal-700', 'bg-gradient-to-br from-indigo-500 to-violet-700', 'bg-gradient-to-br from-amber-400 to-orange-600', 'bg-gradient-to-br from-sky-500 to-blue-700'];
        const propertyFloors = data.floors.filter((floor) => floor.property_id === room.property_id);
        const status = room.booking_status === 'approved' ? 'Booked' : room.booking_status === 'pending' ? 'Request pending' : room.status;
        return <article key={room.id} className="floor-room-card flex aspect-square flex-col justify-between overflow-hidden">
          <div><div className="mb-4 flex items-start justify-between gap-2"><span className={`grid h-11 w-11 place-items-center rounded-2xl text-lg font-extrabold text-white shadow-lg ${accents[index % accents.length]}`}>{String(index + 1).padStart(2, '0')}</span><Badge value={status} /></div><p className="text-[10px] font-extrabold uppercase tracking-[.16em] text-ink-soft">{room.property}</p><h3 className="mt-1 text-xl font-extrabold leading-tight">{room.label}</h3><p className="mt-1 text-xs text-ink-soft">{room.room_type || 'Room type not set'}{room.floor !== null && room.floor !== undefined ? ` · Previous floor ${room.floor}` : ''}</p>
            <div className="mt-4 rounded-2xl bg-white/75 p-3 shadow-inner"><p className="text-[10px] font-bold uppercase tracking-wider text-ink-soft">Room-wise rent</p><p className="text-xl font-extrabold">{inr(room.rent)}<span className="ml-1 text-[10px] font-medium text-ink-soft">/ month</span></p></div>
            {room.booking_status && <div className="mt-3 rounded-xl border border-amber-200/70 bg-amber-50/80 px-3 py-2"><p className="text-[10px] font-extrabold uppercase tracking-wider text-amber-800">{room.booking_status === 'approved' ? 'Booking approved' : 'Booking request'}</p><p className="mt-0.5 truncate text-xs font-semibold text-amber-950">{room.booking_guest || 'Guest'}{room.booking_move_in ? ` · ${new Date(room.booking_move_in).toLocaleDateString('en-IN')}` : ''}</p></div>}
          </div>
          <div className="mt-4 space-y-2 border-t border-white/70 pt-3"><button type="button" className="btn-soft w-full !py-2 !text-xs transition hover:-translate-y-0.5" onClick={() => setViewingUnassignedRoom(room)}>View room details</button>{propertyFloors.length ? <label className="block text-xs font-bold">Assign this room<select aria-label={`Assign ${room.label} to a floor`} className="input mt-1 !bg-white/85" defaultValue="" disabled={busy} onChange={(e) => e.target.value && assignRoom(room.id, e.target.value)}><option value="">Choose a floor</option>{propertyFloors.map((floor) => <option key={floor.id} value={floor.id}>{floor.name}</option>)}</select></label> : <div><p className="mb-2 text-xs text-ink-soft">No floor exists for this property yet.</p><button type="button" className="btn-soft !px-3 !py-2 !text-xs" onClick={() => document.getElementById('floor-form')?.scrollIntoView({ behavior: 'smooth', block: 'center' })}>Go to Add Floor</button></div>}</div>
        </article>;
      })}</div></section>}

      {viewingUnassignedRoom && <div className="fixed inset-0 z-[60] grid place-items-center bg-slate-950/55 p-4 backdrop-blur-sm" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setViewingUnassignedRoom(null); }}><section className="floor-glass-card w-full max-w-lg !bg-white/90" role="dialog" aria-modal="true" aria-labelledby="unassigned-room-title"><div className="mb-5 flex items-start justify-between gap-3"><div><p className="text-xs font-extrabold uppercase tracking-[.16em] text-brand">Unassigned room</p><h2 id="unassigned-room-title" className="mt-1 text-2xl font-extrabold">{viewingUnassignedRoom.label}</h2><p className="text-sm text-ink-soft">{viewingUnassignedRoom.property}</p></div><Badge value={viewingUnassignedRoom.booking_status === 'approved' ? 'Booked' : viewingUnassignedRoom.booking_status === 'pending' ? 'Request pending' : viewingUnassignedRoom.status} /></div><dl className="grid grid-cols-2 gap-3">{[['Monthly rent', inr(viewingUnassignedRoom.rent)], ['Room type', viewingUnassignedRoom.room_type || 'Not set'], ['Current status', viewingUnassignedRoom.status], ['Previous floor', viewingUnassignedRoom.floor ?? 'Not assigned'], ['Booking status', viewingUnassignedRoom.booking_status ?? 'No active booking'], ['Guest', viewingUnassignedRoom.booking_guest ?? '—'], ['Move-in date', viewingUnassignedRoom.booking_move_in ? new Date(viewingUnassignedRoom.booking_move_in).toLocaleDateString('en-IN') : '—']].map(([label, value]) => <div key={label} className="rounded-2xl border border-white bg-white/70 p-3 shadow-sm"><dt className="text-[10px] font-bold uppercase tracking-wider text-ink-soft">{label}</dt><dd className="mt-1 break-words text-sm font-bold">{value}</dd></div>)}</dl><div className="mt-5 flex justify-end"><button type="button" className="btn-primary" onClick={() => setViewingUnassignedRoom(null)}>Close</button></div></section></div>}
    </div>
  );
}
