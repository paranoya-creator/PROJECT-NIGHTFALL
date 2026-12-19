extends Node3D

func _ready() -> void:
	_build_facility()

func _build_facility() -> void:
	var floor_mat := _material(Color(0.10, 0.13, 0.16), 0.82)
	var wall_mat := _material(Color(0.20, 0.23, 0.25), 0.88)
	var red_mat := _material(Color(0.55, 0.025, 0.018), 0.35, true)
	_box("Main floor", Vector3(0, -0.2, 0), Vector3(18, 0.4, 34), floor_mat)
	_box("Ceiling", Vector3(0, 4.2, 0), Vector3(18, 0.35, 34), wall_mat)
	_box("Left wall", Vector3(-9, 2, 0), Vector3(0.4, 4.4, 34), wall_mat)
	_box("Right wall", Vector3(9, 2, 0), Vector3(0.4, 4.4, 34), wall_mat)
	for z in [-17.0, 17.0]:
		_box("End wall", Vector3(0, 2, z), Vector3(18, 4.4, 0.4), wall_mat)
	for z in [-12.0, -5.0, 2.0, 9.0]:
		var lamp := OmniLight3D.new()
		lamp.position = Vector3(0, 3.55, z)
		lamp.light_color = Color(0.72, 0.80, 0.94)
		lamp.light_energy = 2.2
		lamp.omni_range = 8.5
		lamp.shadow_enabled = true
		add_child(lamp)
		var red := OmniLight3D.new()
		red.position = Vector3(8.35, 2.9, z + 1.0)
		red.light_color = Color(1.0, 0.035, 0.018)
		red.light_energy = 1.1
		red.omni_range = 5.0
		add_child(red)
		_box("Ceiling fixture", Vector3(0, 3.88, z), Vector3(1.7, 0.12, 0.35), red_mat)
	for z in [-8.0, 5.0]:
		_box("Side partition", Vector3(5.5, 2, z), Vector3(7, 4, 0.25), wall_mat)
	var door_mat := _material(Color(0.035, 0.045, 0.052), 0.7)
	_box("Sealed laboratory door", Vector3(0, 2, -16.65), Vector3(3.2, 3.8, 0.25), door_mat)

func _box(label: String, pos: Vector3, size: Vector3, mat: Material) -> void:
	var body := StaticBody3D.new()
	body.name = label
	body.position = pos
	var mesh := MeshInstance3D.new()
	var shape_mesh := BoxMesh.new()
	shape_mesh.size = size
	mesh.mesh = shape_mesh
	mesh.material_override = mat
	body.add_child(mesh)
	var collision := CollisionShape3D.new()
	var shape := BoxShape3D.new()
	shape.size = size
	collision.shape = shape
	body.add_child(collision)
	add_child(body)

func _material(color: Color, roughness: float, emission := false) -> StandardMaterial3D:
	var mat := StandardMaterial3D.new()
	mat.albedo_color = color
	mat.roughness = roughness
	if emission:
		mat.emission_enabled = true
		mat.emission = color
		mat.emission_energy_multiplier = 1.8
	return mat
