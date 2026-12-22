const BREAKS = [
  { label: 'Đang pha cà phê', pose: 'coffee', spots: [[7.55, 6.15, Math.PI]] },
  { label: 'Đang nghỉ', pose: 'sit', spots: [[-0.8, 6.85, 0]] },
  {
    label: 'Đang trò chuyện',
    pose: 'talk',
    spots: [
      [-1.4, 3, -Math.PI / 2],
      [0, 3, Math.PI / 2]
    ]
  },
  {
    label: 'Đang chơi bi-a',
    pose: 'pool',
    spots: [
      [-7.8, 6.6, Math.PI / 2],
      [-4.5, 6.6, -Math.PI / 2]
    ]
  }
];

const MEETING_SPOTS = [
  [-1.2, -3.1, -Math.PI / 2],
  [0, -3.1, Math.PI / 2]
];

export class OfficeActivities {
  constructor(stations, navigation) {
    this.stations = stations;
    this.navigation = navigation;
    this.nextBreak = 0;
    this.breakIndex = 0;
    this.lastEvent = 0;
  }

  update(data, missionId, events) {
    for (const station of this.stations)
      station.data = data.find((item) => item.role === station.role);
    if (this.missionId !== missionId) {
      this.missionId = missionId;
      this.lastEvent = events.at(-1)?.sequence || 0;
      for (const station of this.stations) station.activity = null;
      return;
    }

    for (const event of events) {
      if (event.sequence <= this.lastEvent) continue;
      this.lastEvent = event.sequence;
      const channel = event.detail?.channel;
      const directMessage = event.type === 'communication.message' && channel?.startsWith('dm:');
      if (event.type !== 'run.started' && !directMessage) continue;
      const taskId = directMessage ? channel.slice(3) : event.taskId;
      const recipient = this.stations.find((station) => station.data?.taskId === taskId);
      if (!recipient) continue;
      const sender =
        this.stations.find(
          (station) =>
            event.detail?.handoffFrom && station.data?.taskId === event.detail.handoffFrom
        ) || this.stations.find((station) => station.role === 'COO');
      this.assign(
        [sender, recipient],
        {
          label: directMessage
            ? 'Đang trao đổi'
            : event.detail?.handoffFrom
              ? 'Đang bàn giao'
              : 'Đang giao việc',
          pose: 'talk',
          spots: MEETING_SPOTS
        },
        performance.now(),
        true
      );
    }
  }

  assign(stations, activity, now, work = false) {
    stations.forEach((station, index) => {
      if (station)
        station.activity = { ...activity, spot: activity.spots[index], until: now + 11_000, work };
    });
  }

  step(time, delta, reduced) {
    if (!this.nextBreak) this.nextBreak = time + 1500;
    if (!reduced && time >= this.nextBreak) {
      const activity = BREAKS[this.breakIndex++ % BREAKS.length];
      const resting = this.stations.filter(
        (station) =>
          station.data &&
          !station.data.hidden &&
          !station.activity &&
          ['idle', 'waiting', 'done'].includes(station.data.tone) &&
          station.data.connected
      );
      this.assign(resting.slice(0, activity.spots.length), activity, time);
      this.nextBreak = time + 5500;
    }

    let moving = false;
    for (const station of this.stations) {
      const data = station.data;
      if (
        reduced ||
        !data?.connected ||
        time >= station.activity?.until ||
        (data?.tone === 'working' && !station.activity?.work)
      )
        station.activity = null;
      const activity = station.activity;
      const [x, z, facing] = activity?.spot || [station.x, station.z + 0.99, 0];
      const { body } = station.character;
      const destination = x + ',' + z;
      if (station.destination !== destination) {
        station.destination = destination;
        station.path = this.navigation.findPath([body.position.x, body.position.z], [x, z]);
      }
      while (
        station.path.length &&
        Math.hypot(station.path[0][0] - body.position.x, station.path[0][1] - body.position.z) <
          0.00001
      )
        station.path.shift();
      const waypoint = station.path[0];
      const dx = waypoint ? waypoint[0] - body.position.x : 0;
      const dz = waypoint ? waypoint[1] - body.position.z : 0;
      const distance = Math.hypot(dx, dz);
      const walking = !reduced && distance > 0;
      if (walking) {
        const advance = Math.min(distance, delta * 3.5);
        body.position.x += (dx / distance) * advance;
        body.position.z += (dz / distance) * advance;
        body.rotation.y = Math.atan2(-dx, -dz);
      } else if (reduced) {
        body.position.x = x;
        body.position.z = z;
        body.rotation.y = facing;
        station.path = [];
      } else {
        body.rotation.y = facing;
      }
      const arrived = Math.hypot(x - body.position.x, z - body.position.z) < 0.001;
      const pose = walking
        ? 'walk'
        : !arrived
          ? 'stand'
          : activity?.pose || (station.working ? 'work' : 'sit');
      station.pose = pose;
      station.character.animate(time / 1000, pose, reduced);
      station.anchor.set(
        body.position.x,
        ['sit', 'work'].includes(pose) ? 2.04 : 2.36,
        body.position.z
      );
      const caption = station.label?.querySelector('.world-agent-state span');
      const label = !data?.connected
        ? data?.label || 'Chưa xác định'
        : activity && !activity.work
          ? 'Đang rảnh'
          : data?.tone === 'idle'
            ? 'Đang rảnh'
            : data?.label || 'Đang rảnh';
      if (caption && caption.textContent !== label) caption.textContent = label;
      moving ||= walking || !!activity || station.working;
    }
    return !reduced && moving;
  }
}
