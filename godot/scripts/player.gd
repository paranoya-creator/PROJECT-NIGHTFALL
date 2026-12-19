extends CharacterBody3D

@export var walk_speed := 3.2
@export var sprint_speed := 5.1
@export var mouse_sensitivity := 0.0022
@export var gravity := 19.0

@onready var head: Node3D = $Head
@onready var flashlight: SpotLight3D = $Head/Camera3D/Flashlight

var pitch := 0.0
var look_touch_id := -1
var move_touch_id := -1
var move_origin := Vector2.ZERO
var touch_move := Vector2.ZERO

func _ready() -> void:
	Input.mouse_mode = Input.MOUSE_MODE_CAPTURED if not _is_mobile() else Input.MOUSE_MODE_VISIBLE
	_build_mobile_controls()

func _is_mobile() -> bool:
	return OS.has_feature("mobile") or DisplayServer.is_touchscreen_available()

func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventMouseMotion and Input.mouse_mode == Input.MOUSE_MODE_CAPTURED:
		_rotate_view(event.relative)
	elif event is InputEventKey and event.pressed and event.keycode == KEY_ESCAPE:
		Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
	elif event is InputEventScreenTouch:
		if event.pressed:
			if event.position.x < get_viewport().size.x * 0.42 and move_touch_id == -1:
				move_touch_id = event.index
				move_origin = event.position
				touch_move = Vector2.ZERO
			elif event.position.x >= get_viewport().size.x * 0.42 and look_touch_id == -1:
				look_touch_id = event.index
		else:
			if event.index == move_touch_id:
				move_touch_id = -1
				touch_move = Vector2.ZERO
			if event.index == look_touch_id:
				look_touch_id = -1
	elif event is InputEventScreenDrag:
		if event.index == look_touch_id:
			_rotate_view(event.relative * 1.15)
		elif event.index == move_touch_id:
			touch_move = ((event.position - move_origin) / 75.0).limit_length(1.0)

func _rotate_view(delta: Vector2) -> void:
	rotate_y(-delta.x * mouse_sensitivity)
	pitch = clampf(pitch - delta.y * mouse_sensitivity, deg_to_rad(-78), deg_to_rad(78))
	head.rotation.x = pitch

func _physics_process(delta: float) -> void:
	if not is_on_floor():
		velocity.y -= gravity * delta
	var keyboard := Vector2(
		float(Input.is_key_pressed(KEY_D) or Input.is_key_pressed(KEY_RIGHT)) - float(Input.is_key_pressed(KEY_A) or Input.is_key_pressed(KEY_LEFT)),
		float(Input.is_key_pressed(KEY_S) or Input.is_key_pressed(KEY_DOWN)) - float(Input.is_key_pressed(KEY_W) or Input.is_key_pressed(KEY_UP))
	)
	var input_dir := (keyboard + touch_move).limit_length(1.0)
	var forward := -global_transform.basis.z
	var right := global_transform.basis.x
	var direction := (right * input_dir.x + forward * -input_dir.y).normalized()
	var speed := sprint_speed if Input.is_key_pressed(KEY_SHIFT) else walk_speed
	velocity.x = direction.x * speed
	velocity.z = direction.z * speed
	move_and_slide()
	if Input.is_key_just_pressed(KEY_F):
		flashlight.visible = not flashlight.visible

func _build_mobile_controls() -> void:
	if not _is_mobile():
		return
	var layer := CanvasLayer.new()
	add_child(layer)
	var hint := Label.new()
	hint.text = "ЛЕВО: движение   •   ПРАВО: обзор   •   F: фонарь"
	hint.position = Vector2(18, 18)
	hint.add_theme_font_size_override("font_size", 15)
	layer.add_child(hint)
